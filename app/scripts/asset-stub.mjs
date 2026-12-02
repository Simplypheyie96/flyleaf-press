/* Lets the node checks import modules that pull in Vite assets (fonts, images,
   ?url imports): each asset loads as its own file name, the way Vite would
   hand back a URL. Used by `tsx --import ./scripts/asset-stub.mjs`. */
import { register } from 'node:module'

register('data:text/javascript,' + encodeURIComponent(`
const ASSET = /\\.(woff2?|ttf|otf|png|jpe?g|webp|gif|svg|css)(\\?.*)?$/
export async function resolve(spec, ctx, next) {
  if (ASSET.test(spec)) {
    const r = await next(spec.replace(/\\?.*$/, ''), ctx)
    return { ...r, url: r.url + '?asset', format: 'module', shortCircuit: true }
  }
  return next(spec, ctx)
}
export async function load(url, ctx, next) {
  if (url.includes('?asset')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?asset.*$/, '')), shortCircuit: true }
  return next(url, ctx)
}`))
