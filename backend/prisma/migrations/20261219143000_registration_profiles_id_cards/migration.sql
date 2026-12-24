CREATE TYPE "RegistrationRequestType" AS ENUM ('STUDENT', 'FACULTY');
CREATE TYPE "RegistrationRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User" ADD COLUMN "contactEmail" TEXT;
CREATE UNIQUE INDEX "User_contactEmail_key" ON "User"("contactEmail");
ALTER TABLE "Student" ADD COLUMN "phone" TEXT, ADD COLUMN "contactEmail" TEXT, ADD COLUMN "address" TEXT, ADD COLUMN "dateOfBirth" TIMESTAMP(3), ADD COLUMN "photoPath" TEXT;
ALTER TABLE "Faculty" ADD COLUMN "address" TEXT, ADD COLUMN "specialization" TEXT, ADD COLUMN "experienceYears" INTEGER, ADD COLUMN "photoPath" TEXT;

CREATE TABLE "RegistrationRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" "RegistrationRequestType" NOT NULL,
  "status" "RegistrationRequestStatus" NOT NULL DEFAULT 'PENDING',
  "details" JSONB NOT NULL,
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistrationRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RegistrationRequest_userId_key" ON "RegistrationRequest"("userId");
CREATE INDEX "RegistrationRequest_status_type_createdAt_idx" ON "RegistrationRequest"("status", "type", "createdAt");
ALTER TABLE "RegistrationRequest" ADD CONSTRAINT "RegistrationRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegistrationRequest" ADD CONSTRAINT "RegistrationRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "FacultyDepartment" (
  "facultyId" TEXT NOT NULL,
  "departmentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FacultyDepartment_pkey" PRIMARY KEY ("facultyId", "departmentId")
);
CREATE INDEX "FacultyDepartment_departmentId_idx" ON "FacultyDepartment"("departmentId");
ALTER TABLE "FacultyDepartment" ADD CONSTRAINT "FacultyDepartment_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FacultyDepartment" ADD CONSTRAINT "FacultyDepartment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
INSERT INTO "FacultyDepartment" ("facultyId", "departmentId") SELECT "id", "departmentId" FROM "Faculty" ON CONFLICT DO NOTHING;

CREATE TABLE "StudentIdCard" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "cardNo" TEXT NOT NULL,
  "verificationToken" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "StudentIdCard_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StudentIdCard_studentId_key" ON "StudentIdCard"("studentId");
CREATE UNIQUE INDEX "StudentIdCard_cardNo_key" ON "StudentIdCard"("cardNo");
CREATE UNIQUE INDEX "StudentIdCard_verificationToken_key" ON "StudentIdCard"("verificationToken");
CREATE INDEX "StudentIdCard_verificationToken_revokedAt_idx" ON "StudentIdCard"("verificationToken", "revokedAt");
ALTER TABLE "StudentIdCard" ADD CONSTRAINT "StudentIdCard_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
