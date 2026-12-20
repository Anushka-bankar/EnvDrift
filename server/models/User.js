const { Schema, model } = require('mongoose');
const cleanJson = require('../utils/cleanJson');

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true }
);
schema.plugin(cleanJson);
schema.set('toJSON', {
  transform(doc, ret) {
    ret.id = ret._id;
    delete ret._id; delete ret.__v; delete ret.passwordHash;
    return ret;
  },
});
module.exports = model('User', schema);
