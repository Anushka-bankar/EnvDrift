export const CONFIG_MAX_BYTES = 256 * 1024
export const SOURCE_MAX_BYTES = 512 * 1024
export const SOURCE_EXTS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']

const base = (name) => String(name || '').split(/[\\/]/).pop().toLowerCase()

// .env, .env.production, .env.example, production.env, config.json
export function isAllowedConfigName(name) {
  const b = base(name)
  return b.endsWith('.json') || b === '.env' || b.startsWith('.env.') || b.endsWith('.env')
}
export const isAllowedSourceName = (name) => SOURCE_EXTS.some((e) => base(name).endsWith(e))

// Returns an error string, or null when the file may be uploaded.
export function checkConfigFile(file) {
  if (!file) return 'Choose a file first'
  if (!isAllowedConfigName(file.name)) return 'Unsupported file type. Use .env, .env.example, .env.<name> or .json'
  if (file.size === 0) return 'The file is empty'
  if (file.size > CONFIG_MAX_BYTES) return 'File is too large (max 256 KB)'
  return null
}
