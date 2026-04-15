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
    '@hey-api/client-axios',
    {
      name: 'zod',
      dates: {
        local: true, 
      },
    },
    '@tanstack/react-query',
  ],
});
