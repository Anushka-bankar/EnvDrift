const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

const location = new Schema({ file: String, line: Number }, { _id: false });
const finding = new Schema(
  {
    id: String,
    category: { type: String, enum: ['missing', 'modified', 'extra', 'risk', 'duplicate', 'source'] },
    severity: { type: String, enum: ['critical', 'high', 'medium', 'low', 'info'] },
    key: String,
    title: String,
    message: String,
    recommendation: String,
    locations: [location],
  },
  { _id: false }
);
const side = new Schema({ environment: Schema.Types.ObjectId, name: String, type: String, configVersion: Number, fileName: String }, { _id: false });
const rules = new Schema({ required: [String], consistent: [String], environmentSpecific: [String] }, { _id: false });
const deduction = new Schema({ findingId: String, severity: String, penalty: Number, reason: String }, { _id: false });
const scoreRule = new Schema({ severity: String, penalty: Number }, { _id: false });

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    comparison: { type: Schema.Types.ObjectId, ref: 'ComparisonHistory' },
    projectName: String,
    source: side,
    target: side,
    rules,
    findings: [finding],
    passedChecks: [new Schema({ id: String, label: String, origin: String }, { _id: false })],
    consistentKeys: [String],
    summary: {
      issueCount: Number, critical: Number, high: Number, medium: Number, low: Number, info: Number,
      warnings: Number, passedChecks: Number, totalChecks: Number,
    },
    score: {
      value: Number, max: Number,
      status: String, verdict: String,
      deductions: [deduction],
      rules: [scoreRule],
    },
    recommendations: [String],
    sourceScan: {
      scannedAt: Date,
      fileNames: [String],
      stats: Schema.Types.Mixed,
      limitations: [String],
    },
  },
  { timestamps: true }
);
schema.plugin(cleanJson);
module.exports = model('AnalysisReport', schema);
