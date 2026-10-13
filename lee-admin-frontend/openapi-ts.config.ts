import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: 'http://localhost:8002/openapi.json',
  output: 'src/config/api',
  plugins: [
    '@hey-api/schemas',
    {
      dates: true,
      name: '@hey-api/transformers',
    },
    {
      enums: 'javascript',
      name: '@hey-api/typescript',
    },
    {
      name: '@hey-api/sdk',
      transformer: true,
      validator: true,
    },
    {
      // Don't bake the codegen input URL (http://localhost:8002) into the
      // generated client; the runtime base URL comes from axios.config.ts.
      baseUrl: false,
      name: '@hey-api/client-axios',
    },
    {
      name: 'zod',
      dates: {
        local: true, 
      },
    },
    '@tanstack/react-query',
  ],
});
