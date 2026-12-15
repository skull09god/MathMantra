import { describe, expect, it } from 'vitest'
import { canManageCourse } from './course-access'

describe('canManageCourse', () => {
  it('never grants course authoring access to a student, including a legacy course owner', () => {
    expect(canManageCourse('student', 'student-1', 'student-1')).toBe(false)
    expect(canManageCourse('student', 'teacher-1', 'student-1')).toBe(false)
  })

  it('allows a teacher to manage only courses they created', () => {
    expect(canManageCourse('teacher', 'teacher-1', 'teacher-1')).toBe(true)
    expect(canManageCourse('teacher', 'teacher-2', 'teacher-1')).toBe(false)
  })

  it('allows administrators to manage every course', () => {
    expect(canManageCourse('admin', 'teacher-1', 'admin-1')).toBe(true)
  })
})
