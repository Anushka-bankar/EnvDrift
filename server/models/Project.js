const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

const rulesSchema = new Schema(
  {
    required: [String],            // must exist (and be non-empty) in the target environment
    consistent: [String],          // must have the SAME value across environments
    environmentSpecific: [String], // expected to differ; never penalised
  },
  { _id: false }
);

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    type: { type: String, enum: ['web', 'api', 'fullstack', 'mobile', 'other'], default: 'fullstack' },
    rules: { type: rulesSchema, default: () => ({}) },
  },
  { timestamps: true }
);
schema.index({ user: 1, name: 1 }, { unique: true });
schema.plugin(cleanJson);
module.exports = model('Project', schema);
