module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/helpers/offlineValidation.cjs'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.json' }]
  },
  moduleNameMapper: {'\\.png$': '<rootDir>/tests/helpers/assetMock.cjs'},
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node']
};
