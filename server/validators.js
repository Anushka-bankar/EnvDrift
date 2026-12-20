const { z } = require('zod');
const { rulesSchema } = require('./services/rules');

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const TYPES = ['development', 'staging', 'production'];

module.exports = {
  oid,
  register: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
    email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password is too long'),
  }),
  login: z.object({
    email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
    password: z.string().min(1, 'Password is required'),
  }),
  profile: z.object({ name: z.string().trim().min(2).max(60) }),
  password: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(72),
  }),
  projectCreate: z.object({
    name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(80),
    description: z.string().trim().max(500).optional(),
    type: z.enum(['web', 'api', 'fullstack', 'mobile', 'other']).optional(),
    rules: rulesSchema.optional(),
    createDefaultEnvironments: z.boolean().optional(),
  }),
  projectUpdate: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    type: z.enum(['web', 'api', 'fullstack', 'mobile', 'other']).optional(),
    rules: rulesSchema.optional(),
  }),
  environmentCreate: z.object({
    type: z.enum(TYPES).optional(),
    name: z.string().trim().min(2).max(40).optional(),
  }),
  environmentUpdate: z.object({ name: z.string().trim().min(2).max(40) }),
  configJson: z.object({
    fileName: z.string().trim().min(1, 'fileName is required').max(120),
    content: z.string().max(256 * 1024, 'Content too large'),
  }),
  comparison: z.object({
    sourceEnvironmentId: oid,
    targetEnvironmentId: oid,
    rules: rulesSchema.optional(),
  }),
  scanJson: z.object({
    environmentId: oid,
    reportId: oid.optional(),
    sources: z.array(z.object({ fileName: z.string().trim().min(1).max(200), content: z.string().max(512 * 1024) })).max(25).optional(),
  }),
  listQuery: z.object({
    projectId: oid.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
  exportQuery: z.object({ format: z.enum(['json', 'pdf']).default('json') }),
};
