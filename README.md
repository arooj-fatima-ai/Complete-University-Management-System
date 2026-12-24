# Complete University Management System (NFC-IET)

A full-stack, role-based University Management System built with React, TypeScript, Tailwind CSS, Node.js, Express, Prisma ORM, and PostgreSQL.

## Overview
This repository contains the **Complete Integrated University Management System**, including:
- **Authentication & RBAC:** Secure JWT + HTTP-only cookie authentication for Super Admin, University Admin, Admission Officer, Department Head, Faculty, Student, Applicant, and Accountant roles.
- **Admissions Portal:** Online application submission, review workflow, status tracking, and document uploads.
- **Academic Management:** Departments, programs, batches, sections, courses, attendance tracking, and course activities.
- **Student & Faculty Portals:** Personalized dashboards, course materials, attendance, and administrative controls.
- **PostgreSQL & Prisma:** Full relational database schema, migrations, and seed data.

## Technologies Used
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, React Hook Form, Zod, Recharts
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, JWT, Bcryptjs, Multer, Helmet
- **Database:** PostgreSQL
- **DevOps:** Docker Compose, Vitest

## Installation & Setup
1. Copy `.env.example` to `backend/.env` and update the placeholders (`DATABASE_URL`, `JWT_SECRET`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up the database:
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
4. Run the application:
   ```bash
   npm run dev
   ```
5. Run tests & production build:
   ```bash
   npm test
   npm run build
   ```
