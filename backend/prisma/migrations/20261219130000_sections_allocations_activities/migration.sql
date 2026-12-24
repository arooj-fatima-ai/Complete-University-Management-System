CREATE TYPE "AssignmentType" AS ENUM ('ASSIGNMENT', 'QUIZ', 'STUDY_MATERIAL', 'ANNOUNCEMENT');

CREATE TABLE "Section" (
  "id" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "batchStartYear" INTEGER NOT NULL,
  "batchEndYear" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Section_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Section_programId_batchStartYear_batchEndYear_name_key" ON "Section"("programId", "batchStartYear", "batchEndYear", "name");
CREATE INDEX "Section_programId_batchStartYear_batchEndYear_idx" ON "Section"("programId", "batchStartYear", "batchEndYear");
ALTER TABLE "Section" ADD CONSTRAINT "Section_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Student" ADD COLUMN "sectionId" TEXT;
ALTER TABLE "Student" ADD CONSTRAINT "Student_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseRegistration" ADD COLUMN "sectionId" TEXT;
ALTER TABLE "CourseRegistration" ADD CONSTRAINT "CourseRegistration_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CourseAllocation" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "semesterId" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "facultyId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CourseAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CourseAllocation_courseId_semesterId_sectionId_key" ON "CourseAllocation"("courseId", "semesterId", "sectionId");
CREATE INDEX "CourseAllocation_facultyId_semesterId_sectionId_idx" ON "CourseAllocation"("facultyId", "semesterId", "sectionId");
ALTER TABLE "CourseAllocation" ADD CONSTRAINT "CourseAllocation_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseAllocation" ADD CONSTRAINT "CourseAllocation_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseAllocation" ADD CONSTRAINT "CourseAllocation_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseAllocation" ADD CONSTRAINT "CourseAllocation_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Assignment" ALTER COLUMN "dueAt" DROP NOT NULL;
ALTER TABLE "Assignment" ADD COLUMN "sectionId" TEXT;
ALTER TABLE "Assignment" ADD COLUMN "semesterId" TEXT;
ALTER TABLE "Assignment" ADD COLUMN "type" "AssignmentType" NOT NULL DEFAULT 'ASSIGNMENT';
ALTER TABLE "Assignment" ADD COLUMN "marks" DOUBLE PRECISION;
ALTER TABLE "Assignment" ADD COLUMN "filePath" TEXT;
ALTER TABLE "Assignment" ADD COLUMN "fileName" TEXT;
ALTER TABLE "Assignment" ADD COLUMN "mimeType" TEXT;
ALTER TABLE "Assignment" ADD COLUMN "sizeBytes" INTEGER;
CREATE INDEX "Assignment_courseId_semesterId_sectionId_type_createdAt_idx" ON "Assignment"("courseId", "semesterId", "sectionId", "type", "createdAt");
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Submission" ADD COLUMN "fileName" TEXT;
ALTER TABLE "Submission" ADD COLUMN "mimeType" TEXT;
ALTER TABLE "Submission" ADD COLUMN "sizeBytes" INTEGER;
