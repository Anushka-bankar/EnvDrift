const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    type: { type: String, enum: ['development', 'staging', 'production'], required: true },
  },
  { timestamps: true }
);
schema.index({ project: 1, type: 1 }, { unique: true });
schema.plugin(cleanJson);
module.exports = model('Environment', schema);
