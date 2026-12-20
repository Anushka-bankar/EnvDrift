const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/respond');

const COST = env.NODE_ENV === 'test' ? 4 : 12;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', COST); // equalises timing for unknown emails

function ttlMs() {
  const m = /^(\d+)([smhd])$/.exec(env.JWT_EXPIRES_IN);
  const unit = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m ? m[2] : 'd'];
  return (m ? Number(m[1]) : 7) * unit;
}
function cookieOptions() {
  const sameSite = env.COOKIE_SAMESITE || 'lax';
  return { httpOnly: true, secure: env.isProd || sameSite === 'none', sameSite, path: '/' };
}
function issue(res, user) {
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
  res.cookie('token', token, { ...cookieOptions(), maxAge: ttlMs() });
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.valid.body;
  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, COST) });
  issue(res, user);
  ok(res, { user }, 201);
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) throw new AppError('Invalid email or password', 401);
  issue(res, user);
  ok(res, { user });
});

exports.logout = (req, res) => {
  res.clearCookie('token', cookieOptions());
  ok(res, { message: 'Logged out' });
};

exports.me = (req, res) => ok(res, { user: req.user });

exports.updateProfile = asyncHandler(async (req, res) => {
  req.user.name = req.valid.body.name;
  await req.user.save();
  ok(res, { user: req.user });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new AppError('Current password is incorrect', 400);
  user.passwordHash = await bcrypt.hash(newPassword, COST);
  await user.save();
  ok(res, { message: 'Password updated' });
});
