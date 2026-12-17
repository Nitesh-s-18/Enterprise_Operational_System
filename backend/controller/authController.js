import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { User, Department } from '../models/index.js';
import { env } from '../config/env.js';

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, email: user.email }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export async function register(req, res, next) {
  try {
    const { name, email, password, role, departmentCode, title } = req.validatedBody;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Public self-registration defaults to VIEWER unless an authenticated ADMIN creates elevated users
    const safeRole = req.user?.role === 'ADMIN' ? role : 'VIEWER';
    const department = departmentCode
      ? await Department.findOne({ code: departmentCode.toUpperCase() })
      : await Department.findOne({ code: 'OPS' });

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: safeRole,
      department: department?._id || null,
      title: title || `${safeRole} User`,
    });

    const populated = await User.findById(user._id).populate('department');
    const token = signToken(user);

    res.status(201).json({
      token,
      user: {
        _id: populated._id,
        name: populated.name,
        email: populated.email,
        role: populated.role,
        title: populated.title,
        department: populated.department,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash').populate('department');
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials or inactive account' });
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
        department: user.department,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({ user: req.user });
}

export async function listUsers(req, res, next) {
  try {
    const users = await User.find({}).populate('department').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateUserRole(req, res, next) {
  try {
    const { id } = req.params;
    const { role, isActive, departmentId, title } = req.body;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (role && ['ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER'].includes(role)) user.role = role;
    if (typeof isActive === 'boolean') user.isActive = isActive;
    if (departmentId) user.department = departmentId;
    if (title) user.title = title;

    await user.save();
    const populated = await User.findById(user._id).populate('department');
    res.json({ user: populated });
  } catch (err) {
    next(err);
  }
}

export async function listDepartments(req, res, next) {
  try {
    const departments = await Department.find({}).sort({ code: 1 });
    res.json({ departments });
  } catch (err) {
    next(err);
  }
}

export async function createDepartment(req, res, next) {
  try {
    const { code, name, annualBudget, costCenter } = req.body;
    const dept = await Department.create({
      code: String(code).toUpperCase(),
      name,
      annualBudget: Number(annualBudget || 1000000),
      costCenter: costCenter || `CC-${Math.floor(100 + Math.random() * 900)}`,
    });
    res.status(201).json({ department: dept });
  } catch (err) {
    next(err);
  }
}
