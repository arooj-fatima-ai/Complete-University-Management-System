The initial SQL migration is generated from `schema.prisma` during setup by running:

```bash
npm run db:migrate
```

The resulting timestamped migration directory is kept in source control for subsequent deployments. This source package does not contain a generated migration because the Prisma CLI could not be installed in the build environment.
