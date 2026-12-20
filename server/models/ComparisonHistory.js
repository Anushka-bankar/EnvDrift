const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

// a sub-schema is required: a plain nested object with a field called `type` would be read as a type declaration
const side = new Schema({ environment: Schema.Types.ObjectId, name: String, type: String, configVersion: Number }, { _id: false });

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    projectName: String,
    source: side,
    target: side,
    issueCount: Number,
    score: Number,
    status: { type: String, enum: ['ready', 'review', 'attention'] },
    report: { type: Schema.Types.ObjectId, ref: 'AnalysisReport' },
  },
  { timestamps: true }
);
schema.index({ user: 1, createdAt: -1 });
schema.plugin(cleanJson);
module.exports = model('ComparisonHistory', schema);
