// Mongoose plugin: expose `id`, hide `_id`/`__v` in API output.
module.exports = function cleanJson(schema) {
  const prev = schema.options.toJSON && schema.options.toJSON.transform;
  schema.set('toJSON', {
    virtuals: false,
    transform(doc, ret, options) {
      ret.id = ret._id;
      delete ret._id;
      delete ret.__v;
      return prev ? prev(doc, ret, options) : ret;
    },
  });
};
