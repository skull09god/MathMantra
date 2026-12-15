export type CourseRole = 'student' | 'teacher' | 'admin'

/** Students never receive authoring controls, even if legacy data lists them as course creator. */
export function canManageCourse(role: CourseRole, createdBy: string, userId: string): boolean {
  return role === 'admin' || (role === 'teacher' && createdBy === userId)
}
