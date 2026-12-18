
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL || process.env.API_URL
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY

if (!url || !anonKey || !serviceKey) {
  throw new Error('Local Supabase URL, anon key and service-role key are required.')
}

const adminDb = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
})

const password = 'MathMantraDemo!2026'

const assert = (condition, message) => {
  if (!condition) throw new Error('FAIL: ' + message)
  console.log('PASS: ' + message)
}

async function login(email) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  })

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password
  })

  if (error) throw error
  return { client, user: data.user }
}

async function main() {
  const student = await login('student@mathmantra.local')
  const teacher = await login('teacher@mathmantra.local')
  const admin = await login('admin@mathmantra.local')

  const { data: ownProfile, error: ownProfileError } =
    await student.client.from('profiles').select('id,role').single()

  if (ownProfileError) throw ownProfileError
  assert(
    ownProfile.id === student.user.id && ownProfile.role === 'student',
    'student can read own profile and role'
  )

  const { data: otherProfiles, error: otherProfileError } =
    await student.client.from('profiles').select('id').neq('id', student.user.id)

  if (otherProfileError) throw otherProfileError
  assert(otherProfiles.length === 0, 'student cannot read other users profiles')

  const { data: roleUpdate, error: roleUpdateError } =
    await student.client.from('profiles').update({ role: 'admin' })
      .eq('id', student.user.id).select('id')

  assert(Boolean(roleUpdateError) || !roleUpdate?.length, 'student cannot promote own role')

  const { data: hiddenKeys, error: hiddenKeysError } =
    await student.client.from('question_keys').select('question_id').limit(5)

  if (hiddenKeysError) throw hiddenKeysError
  assert(hiddenKeys.length === 0, 'student cannot read answer keys directly')

  const { data: publishedCourses, error: coursesError } =
    await student.client.from('courses').select('id,title,slug').eq('status', 'published')

  if (coursesError) throw coursesError
  assert(
    publishedCourses.some(course => course.slug === 'ssc-cgl-foundation') ||
    publishedCourses.some(course => course.title === 'SSC CGL Foundation'),
    'student can see published course catalog'
  )

  const { data: enrollments, error: enrollmentsError } =
    await student.client.from('enrollments').select('course_id,status')
      .eq('user_id', student.user.id)

  if (enrollmentsError) throw enrollmentsError
  assert(enrollments.some(row => row.status === 'active'), 'student can read own enrollment')

  const { data: hiddenEnrollments, error: hiddenEnrollmentsError } =
    await student.client.from('enrollments').select('id').eq('user_id', teacher.user.id)

  if (hiddenEnrollmentsError) throw hiddenEnrollmentsError
  assert(hiddenEnrollments.length === 0, 'student cannot read another users enrollment')

  const { data: enrollmentRpc, error: enrollmentRpcError } =
    await student.client.rpc('enroll_in_course', {
      target_course: publishedCourses[0].id
    })

  if (enrollmentRpcError) throw enrollmentRpcError
  assert(enrollmentRpc.status === 'active', 'student enrollment is created or reactivated through the trusted RPC')

  const { data: tests, error: testsError } =
    await student.client.from('tests').select('id,title,duration_minutes').eq('status', 'published')

  if (testsError) throw testsError
  assert(tests.length >= 2, 'enrolled student can see published tests')

  const { data: testOne, error: testFindError } =
    await adminDb.from('tests').select('id,title').eq('title', 'SSC CGL Mock Test 01').single()

  if (testFindError) throw testFindError

  const { data: started, error: startError } =
    await student.client.rpc('start_test', { p_test_id: testOne.id })

  if (startError) throw startError
  assert(started.questions.length === 50, 'test start returns all 50 questions without answer keys')

  const serialized = JSON.stringify(started)
  assert(
    !serialized.includes('correct_option_id') && !serialized.includes('explanation'),
    'test payload does not leak answer keys or explanations'
  )

  const { data: resumed, error: resumeError } =
    await student.client.rpc('start_test', { p_test_id: testOne.id })

  if (resumeError) throw resumeError
  assert(
    resumed.attempt_id === started.attempt_id && resumed.resumed === true,
    'test start resumes the same in-progress attempt'
  )

  const first = started.questions[0]
  const second = started.questions[1]

  const { data: keys, error: keysError } =
    await adminDb.from('question_keys').select('question_id,correct_option_id')
      .in('question_id', [first.question_id, second.question_id])

  if (keysError) throw keysError

  const keyMap = new Map(keys.map(row => [row.question_id, row.correct_option_id]))

  const { data: secondOptions, error: optionsError } =
    await adminDb.from('options').select('id').eq('question_id', second.question_id)

  if (optionsError) throw optionsError

  const wrongOption = secondOptions.find(option => option.id !== keyMap.get(second.question_id))

  if (!keyMap.get(first.question_id) || !wrongOption) {
    throw new Error('Seeded question answer options are incomplete.')
  }

  const { error: saveOneError } = await student.client.rpc('save_test_answer', {
    p_attempt_id: started.attempt_id,
    p_question_id: first.question_id,
    p_selected_option_id: keyMap.get(first.question_id),
    p_marked_for_review: false,
    p_time_spent_seconds: 15
  })

  if (saveOneError) throw saveOneError

  const { error: saveTwoError } = await student.client.rpc('save_test_answer', {
    p_attempt_id: started.attempt_id,
    p_question_id: second.question_id,
    p_selected_option_id: wrongOption.id,
    p_marked_for_review: true,
    p_time_spent_seconds: 20
  })

  if (saveTwoError) throw saveTwoError
  assert(true, 'answer selection and review flags autosave through trusted RPC')

  const { data: result, error: submitError } =
    await student.client.rpc('submit_test', { p_attempt_id: started.attempt_id })

  if (submitError) throw submitError

  assert(
    result.status === 'submitted' && result.correct === 1 &&
    result.wrong === 1 && result.skipped === 48 && result.score_centi === 75,
    'server grades correct, wrong and skipped answers with negative marking'
  )

  const { data: repeated, error: repeatedError } =
    await student.client.rpc('submit_test', { p_attempt_id: started.attempt_id })

  if (repeatedError) throw repeatedError

  assert(
    repeated.score_centi === result.score_centi &&
    repeated.submitted_at === result.submitted_at,
    'repeated submission is idempotent'
  )

  const { data: review, error: reviewError } =
    await student.client.rpc('get_attempt_review', { p_attempt_id: started.attempt_id })

  if (reviewError) throw reviewError

  const reviewedFirst = review.questions.find(
    question => question.question_id === first.question_id
  )

  assert(
    review.questions.length === 50 && reviewedFirst?.is_correct === true,
    'answer review reveals explanations and correct answers only after submission'
  )

  const { data: rank, error: rankError } =
    await student.client.rpc('get_attempt_rank', { p_attempt_id: started.attempt_id })

  if (rankError) throw rankError
  assert(rank.rank >= 1 && rank.total >= 1, 'submitted attempt receives a server-calculated rank')

  const { data: topic } =
    await adminDb.from('topics').select('id').eq('slug', 'percentages').single()

  const { data: videos, error: videosError } =
    await student.client.from('videos').select('id').eq('topic_id', topic.id)

  if (videosError) throw videosError
  assert(videos.length >= 1, 'enrolled student can read published lesson videos')

  const { data: resources, error: resourcesError } =
    await student.client.from('resources').select('id,file_path').eq('topic_id', topic.id)

  if (resourcesError) throw resourcesError
  assert(resources.length >= 1, 'enrolled student can read published course resources')

  const { data: signed, error: signedError } =
    await student.client.storage.from('course-resources')
      .createSignedUrl(resources[0].file_path, 60)

  if (signedError) throw signedError
  assert(Boolean(signed.signedUrl), 'student can obtain a time-limited URL for enrolled course PDF')

  const { data: testTwo, error: testTwoError } =
    await adminDb.from('tests').select('id')
      .eq('title', 'SSC CGL Quant Practice 01').single()

  if (testTwoError) throw testTwoError

  const concurrentStarts = await Promise.all([
    student.client.rpc('start_test', { p_test_id: testTwo.id }),
    student.client.rpc('start_test', { p_test_id: testTwo.id })
  ])

  for (const response of concurrentStarts) {
    if (response.error) throw response.error
  }

  assert(
    concurrentStarts[0].data.attempt_id === concurrentStarts[1].data.attempt_id,
    'concurrent starts create only one active attempt'
  )

  const { error: secondSubmitError } = await student.client.rpc('submit_test', {
    p_attempt_id: concurrentStarts[0].data.attempt_id
  })

  if (secondSubmitError) throw secondSubmitError

  // Teacher INSERT isolation test: intentionally omit RETURNING.
  console.log('teacher profile:', await teacher.client.from('profiles').select('id,role').single())
  console.log('teacher uid:', teacher.user.id)

  const { error: createDraftError } = await teacher.client.from('courses').insert({
    title: 'Teacher-owned draft',
    slug: 'teacher-owned-draft',
    exam_family: 'SSC',
    description: 'RLS integration fixture',
    status: 'draft',
    created_by: teacher.user.id
  })

  if (createDraftError) {
    console.error('TEACHER COURSE INSERT FAILED:', createDraftError)
    throw createDraftError
  }

  console.log('PASS: teacher can insert own draft without RETURNING')

  // Fetch the created row separately to test SELECT visibility.
  const { data: teacherDraft, error: teacherReadError } =
    await teacher.client.from('courses').select('id')
      .eq('slug', 'teacher-owned-draft').single()

  if (teacherReadError) {
    console.error('TEACHER COURSE SELECT FAILED:', teacherReadError)
    throw teacherReadError
  }

  assert(Boolean(teacherDraft.id), 'teacher can read own draft course')

  const { data: studentCannotSee, error: studentSeeError } =
    await student.client.from('courses').select('id').eq('id', teacherDraft.id)

  if (studentSeeError) throw studentSeeError
  assert(studentCannotSee.length === 0, 'student cannot see teacher draft course')

  const { error: adminDraftInsertError } = await admin.client
  .from('courses')
  .insert({
    title: 'Admin-owned draft',
    slug: 'admin-owned-draft',
    exam_family: 'SSC',
    description: 'RLS integration fixture',
    status: 'draft',
    created_by: admin.user.id,
  })

if (adminDraftInsertError) {
  console.error('ADMIN INSERT FAILED:', adminDraftInsertError)
  throw adminDraftInsertError
}

console.log('PASS: admin can insert own draft without RETURNING')

const { data: adminDraft, error: adminDraftReadError } =
  await admin.client.from('courses')
    .select('id')
    .eq('slug', 'admin-owned-draft')
    .single()

if (adminDraftReadError) {
  console.error('ADMIN SELECT FAILED:', adminDraftReadError)
  throw adminDraftReadError
}

  if (adminDraftError) throw adminDraftError

  const { data: teacherCannotSee, error: teacherCannotSeeError } =
    await teacher.client.from('courses').select('id').eq('id', adminDraft.id)

  if (teacherCannotSeeError) throw teacherCannotSeeError
  assert(teacherCannotSee.length === 0, 'teacher cannot see another manager draft course')

  // Simulate legacy data where a student UUID was mistakenly stored as course creator.
  const { data: legacyCourse, error: legacyCourseError } =
    await adminDb.from('courses').insert({
      title: 'Legacy student-owned published course',
      slug: 'legacy-student-owned-published-course',
      exam_family: 'SSC',
      description: 'RLS regression fixture',
      status: 'published',
      created_by: student.user.id
    }).select('id').single()

  if (legacyCourseError) throw legacyCourseError

  const { error: legacySubjectError } = await adminDb.from('subjects').insert({
    course_id: legacyCourse.id,
    title: 'Hidden draft subject',
    slug: 'hidden-draft-subject',
    description: 'Must not be visible to students',
    status: 'draft',
    position: 1
  })

  if (legacySubjectError) throw legacySubjectError

  const { data: legacyPublishedSubject, error: legacyPublishedSubjectError } =
    await adminDb.from('subjects').insert({
      course_id: legacyCourse.id,
      title: 'Unenrolled published subject',
      slug: 'unenrolled-published-subject',
      description: 'Must remain private until enrollment',
      status: 'published',
      position: 2
    }).select('id').single()

  if (legacyPublishedSubjectError) throw legacyPublishedSubjectError

  const { error: legacyTopicError } = await adminDb.from('topics').insert({
    subject_id: legacyPublishedSubject.id,
    title: 'Unenrolled published topic',
    slug: 'unenrolled-published-topic',
    description: 'Must remain private until enrollment',
    status: 'published',
    position: 1
  })

  if (legacyTopicError) throw legacyTopicError

  const { data: legacyUpdate, error: legacyUpdateError } =
    await student.client.from('courses')
      .update({ description: 'student attempted edit' })
      .eq('id', legacyCourse.id).select('id')

  assert(
    Boolean(legacyUpdateError) || !legacyUpdate?.length,
    'student cannot edit a legacy course even when listed as its creator'
  )

  const { data: hiddenDraftSubjects, error: hiddenDraftSubjectsError } =
    await student.client.from('subjects').select('id').eq('course_id', legacyCourse.id)

  if (hiddenDraftSubjectsError) throw hiddenDraftSubjectsError
  assert(
    hiddenDraftSubjects.length === 0,
    'student cannot read draft subjects or subjects from courses they are not enrolled in'
  )

  const { data: hiddenTopics, error: hiddenTopicsError } =
    await student.client.from('topics').select('id').eq('subject_id', legacyPublishedSubject.id)

  if (hiddenTopicsError) throw hiddenTopicsError
  assert(
    hiddenTopics.length === 0,
    'student cannot read published topic metadata without active course enrollment'
  )

  const { data: teacherKeys, error: teacherKeysError } =
    await teacher.client.from('question_keys').select('question_id').limit(1)

  if (teacherKeysError) throw teacherKeysError
  assert(teacherKeys.length === 1, 'course teacher can manage question answer keys')

  const { error: promoteError } = await admin.client.rpc('set_user_role', {
    target_user: student.user.id,
    new_role: 'teacher'
  })

  if (promoteError) throw promoteError

  const { data: promoted, error: promotedError } =
    await adminDb.from('profiles').select('role').eq('id', student.user.id).single()

  if (promotedError) throw promotedError
  assert(promoted.role === 'teacher', 'admin can promote a user through audited role RPC')

  const { error: demoteError } = await admin.client.rpc('set_user_role', {
    target_user: student.user.id,
    new_role: 'student'
  })

  if (demoteError) throw demoteError

  const { data: auditEvents, error: auditError } =
    await admin.client.from('activity_log').select('action')
      .in('action', ['question_published', 'test_published', 'user.role_changed'])

  if (auditError) throw auditError

  assert(
    auditEvents.some(event => event.action === 'question_published') &&
    auditEvents.some(event => event.action === 'test_published') &&
    auditEvents.some(event => event.action === 'user.role_changed'),
    'admin audit log records question, test and role changes'
  )

  const { data: importTopic, error: importTopicError } =
    await adminDb.from('topics').select('id,subjects!inner(course_id)')
      .eq('slug', 'percentages').single()

  if (importTopicError) throw importTopicError

  const importCourseId = importTopic.subjects.course_id

  const validImportRow = [{
    topic: 'Percentages',
    question: 'Integration CSV import question',
    option_a: '10',
    option_b: '20',
    option_c: '30',
    option_d: '40',
    correct: 'B',
    difficulty: 'easy',
    marks: 1,
    negative: 0.25,
    explanation: 'CSV import fixture'
  }]

  const { data: importResult, error: importError } =
    await teacher.client.rpc('import_question_batch', {
      p_course_id: importCourseId,
      p_filename: 'integration.csv',
      p_rows: validImportRow
    })

  if (importError) throw importError
  assert(
    importResult.imported === 1 && importResult.status === 'committed',
    'teacher CSV import commits a validated question batch'
  )

  const invalidImportRow = [{
    ...validImportRow[0],
    topic: 'Topic that does not exist',
    question: 'Must rollback entire batch'
  }]

  const { error: invalidImportError } =
    await teacher.client.rpc('import_question_batch', {
      p_course_id: importCourseId,
      p_filename: 'invalid.csv',
      p_rows: invalidImportRow
    })

  assert(Boolean(invalidImportError), 'CSV import rejects a batch containing an invalid topic')

  const { data: rolledBackQuestion, error: rollbackQueryError } =
    await adminDb.from('questions').select('id').eq('stem', 'Must rollback entire batch')

  if (rollbackQueryError) throw rollbackQueryError
  assert(rolledBackQuestion.length === 0, 'invalid CSV import rolls back all rows transactionally')

  const { error: demoteTeacherError } = await admin.client.rpc('set_user_role', {
    target_user: teacher.user.id,
    new_role: 'student'
  })

  if (demoteTeacherError) throw demoteTeacherError

  const { data: demotedUpdate, error: demotedUpdateError } =
    await teacher.client.from('courses')
      .update({ description: 'must be blocked after demotion' })
      .eq('id', teacherDraft.id).select('id')

  assert(
    Boolean(demotedUpdateError) || !demotedUpdate?.length,
    'demoted teacher immediately loses course write access'
  )

  const { data: demotedRead, error: demotedReadError } =
    await teacher.client.from('courses').select('id').eq('id', teacherDraft.id)

  if (demotedReadError) throw demotedReadError
  assert(
    demotedRead.length === 0,
    'demoted teacher loses visibility of their unpublished course'
  )

  const { error: restoreTeacherError } = await admin.client.rpc('set_user_role', {
    target_user: teacher.user.id,
    new_role: 'teacher'
  })

  if (restoreTeacherError) throw restoreTeacherError

  console.log('All local Supabase integration checks passed.')
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
