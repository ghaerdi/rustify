/**
 * Lets TypeScript type the `with { type: "text" }` file imports the README
 * tests use (Bun resolves them at runtime).
 *
 * @module
 */
declare module "*.md" {
  const text: string;
  export default text;
}
