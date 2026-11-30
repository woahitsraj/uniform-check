import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import adapter from '@sveltejs/adapter-static';

export default defineConfig({ plugins: [sveltekit({
  adapter: adapter({ fallback: 'index.html' }),
  paths: { relative: true },
  csp: { directives: { 'default-src': ['self'], 'style-src': ['self', 'unsafe-inline'], 'script-src': ['self'] } }
})] });
