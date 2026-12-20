const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

// SAFE METADATA ONLY. There is intentionally no field that can hold a raw value.
const variableSchema = new Schema(
  {
    name: { type: String, required: true },
    valueType: { type: String, enum: ['empty', 'boolean', 'number', 'url', 'string'], required: true },
    sensitive: Boolean,
    empty: Boolean,
    fingerprint: String, // keyed HMAC, never returned by the API
    traits: { type: Schema.Types.Mixed, default: {} }, // derived booleans/lengths, e.g. {isWildcard, insecureHttp}
  },
  { _id: false }
);

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    environment: { type: Schema.Types.ObjectId, ref: 'Environment', required: true },
    version: { type: Number, required: true },
    fileName: { type: String, required: true },
    format: { type: String, enum: ['env', 'json'], required: true },
    keyCount: Number,
    duplicateKeys: [new Schema({ key: String, lines: [Number] }, { _id: false })],
    warnings: [new Schema({ line: Number, message: String }, { _id: false })],
    variables: [variableSchema],
  },
  { timestamps: true }
);
schema.index({ environment: 1, version: -1 }, { unique: true });
schema.plugin(cleanJson);
schema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id;
    delete ret._id; delete ret.__v;
    if (ret.variables) ret.variables = ret.variables.map(({ fingerprint, ...rest }) => rest);
    return ret;
  },
});
module.exports = model('ConfigurationMetadata', schema);
