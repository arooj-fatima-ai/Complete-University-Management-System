import { Navigate, useParams } from 'react-router-dom';
import type { User } from '../types';
import { AdmissionsPage } from './AdmissionsPage';
import { DocumentsPage } from './DocumentsPage';
import { ResourcePage } from './ResourcePage';
import { UserManagementPage } from './UserManagementPage';
import { StudentPortalPage } from './StudentPortalPage';
import { CourseActivitiesPage } from './CourseActivitiesPage';
import { SectionAttendancePage } from './SectionAttendancePage';
import { AccountApprovalsPage } from './AccountApprovalsPage';
import { ProfileManagementPage } from './ProfileManagementPage';
import { StudentIdCardsPage } from './StudentIdCardsPage';

const resourceMap: Record<string,string> = {
  students:'students', faculty:'faculty', departments:'departments', programs:'programs', sessions:'sessions', semesters:'semesters',
  courses:'courses', sections:'sections', courseAssignments:'courseAssignments', courseAllocations:'courseAllocations', courseRegistrations:'courseRegistrations', timetables:'timetables', attendance:'attendance', examinations:'examinations', marks:'marks', results:'results', feeStructures:'feeStructures', challans:'challans', payments:'payments',
  libraryBooks:'libraryBooks', bookIssues:'bookIssues', hostels:'hostels', hostelRooms:'hostelRooms', hostelAllocations:'hostelAllocations', transportRoutes:'transportRoutes', vehicles:'vehicles', transportRegistrations:'transportRegistrations', scholarships:'scholarships', academicEvents:'academicEvents', gradingScales:'gradingScales', admissionAssessments:'admissionAssessments', meritLists:'meritLists', meritListEntries:'meritListEntries', complaints:'complaints', announcements:'announcements', auditLogs:'auditLogs', assignments:'assignments'
};

export function SectionRouter({ user }: { user: User }) {
  const { section: routeSection = '' } = useParams();
  const section = routeSection;
  if (section === 'admissions') return <AdmissionsPage user={user}/>;
  if (section === 'users') return <UserManagementPage user={user}/>;
  if (section === 'documents') return <DocumentsPage user={user}/>;
  if (section === 'assignments') return <CourseActivitiesPage user={user}/>;
  if (section === 'attendance') return <SectionAttendancePage/>;
  if (section === 'approvals') return <AccountApprovalsPage/>;
  if (section === 'profile' && ['STUDENT','FACULTY'].includes(user.role)) return <ProfileManagementPage user={user}/>;
  if (section === 'id-cards' && ['STUDENT','SUPER_ADMIN','UNIVERSITY_ADMIN'].includes(user.role)) return <StudentIdCardsPage user={user}/>;
  if (['my-courses','my-attendance','my-results','my-fees'].includes(section) && user.role === 'STUDENT') return <StudentPortalPage section={section}/>;
  if (section in resourceMap) return <ResourcePage resource={resourceMap[section]} user={user}/>;
  return <Navigate to="/portal" replace/>;
}
