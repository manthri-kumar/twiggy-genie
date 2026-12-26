import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwind(),{
  name:'public-build-info',
  generateBundle(){
    this.emitFile({type:'asset',fileName:'assets/build-info.json',source:JSON.stringify({commit:process.env.VERCEL_GIT_COMMIT_SHA??null,branch:process.env.VERCEL_GIT_COMMIT_REF??null})});
  }
}]});
