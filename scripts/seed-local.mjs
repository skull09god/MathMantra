import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const supabaseUrl = process.env.SUPABASE_URL || process.env.API_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Set SUPABASE_URL (or API_URL) and SUPABASE_SERVICE_ROLE_KEY (or SERVICE_ROLE_KEY) from your local Supabase CLI output.')
}

const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
const demoPassword = 'MathMantraDemo!2026'

async function ensureUser(email, fullName, role) {
  const { data: list, error: listError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listError) throw listError
  let user = list.users.find(item => item.email?.toLowerCase() === email.toLowerCase())
  if (!user) {
    const { data, error } = await db.auth.admin.createUser({ email, password: demoPassword, email_confirm: true, user_metadata: { full_name: fullName } })
    if (error) throw error
    user = data.user
  } else {
    const { data, error } = await db.auth.admin.updateUserById(user.id, { password: demoPassword, email_confirm: true, user_metadata: { full_name: fullName } })
    if (error) throw error
    user = data.user
  }
  const { error: profileError } = await db.from('profiles').update({ full_name: fullName, role, is_active: true }).eq('id', user.id)
  if (profileError) throw profileError
  return user
}

async function upsertOne(table, row, onConflict) {
  const { data, error } = await db.from(table).upsert(row, { onConflict }).select('*').single()
  if (error) throw error
  return data
}

function shiftWord(word, amount) {
  return [...word].map(char => String.fromCharCode(65 + ((char.charCodeAt(0) - 65 + amount + 26) % 26))).join('')
}
function wordFromIndex(index) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let n = index
  let word = ''
  for (let i = 0; i < 3; i += 1) { word = alphabet[n % 26] + word; n = Math.floor(n / 26) }
  return word
}
function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}
function makeOptions(answer, index, textMode = false) {
  let values
  if (textMode && answer.includes('/')) {
    const [numerator, denominator] = answer.split('/').map(Number)
    values = [answer, (numerator + 1) + '/' + denominator, numerator + '/' + (denominator + 1), Math.max(1, numerator - 1) + '/' + denominator]
  } else if (textMode) values = [answer, shiftWord(answer, 2), [...answer].reverse().join(''), shiftWord(answer, -1)]
  else {
    const n = Number(answer)
    values = [n, n + 3 + (index % 5), Math.max(0, n - 4 - (index % 4)), n + 9 + (index % 7)]
    values = values.map(formatNumber)
  }
  values = [...new Set(values)]
  while (values.length < 4) values.push(textMode ? shiftWord(answer, values.length + 1) : formatNumber(Number(answer) + values.length * 11 + 1))
  const rotation = index % values.length
  values = values.slice(rotation).concat(values.slice(0, rotation))
  return values.slice(0, 4).map((value, position) => ({ id: randomUUID(), label: String.fromCharCode(65 + position), option_text: value, position, isCorrect: value === answer }))
}

function buildQuestion(topic, index) {
  let stem, answer, explanation, textMode = false
  if (topic.kind === 'percentage') {
    const percent = 10 + (index % 9) * 5
    const number = 200 + (index % 16) * 50
    answer = formatNumber(number * percent / 100)
    stem = 'What is ' + percent + '% of ' + number + '?'
    explanation = percent + '% of ' + number + ' = (' + percent + ' / 100) × ' + number + ' = ' + answer + '.'
  } else if (topic.kind === 'profit') {
    const cost = 1000 + (index % 15) * 100
    const rate = 5 + (index % 9) * 5
    answer = formatNumber(cost * (100 + rate) / 100)
    stem = 'An article costs ₹' + cost + '. If it is sold at a profit of ' + rate + '%, what is its selling price?'
    explanation = 'Selling price = cost × (100 + profit%) / 100 = ₹' + answer + '.'
  } else if (topic.kind === 'ratio') {
    const a = 2 + (index % 5)
    const b = 3 + ((index * 2) % 7)
    const multiplier = 3 + (index % 8)
    const total = (a + b) * multiplier
    answer = formatNumber(a * multiplier)
    stem = 'Two quantities are in the ratio ' + a + ':' + b + '. If their sum is ' + total + ', what is the first quantity?'
    explanation = 'Total parts = ' + (a + b) + '. One part = ' + total + ' / ' + (a + b) + ' = ' + multiplier + '. First quantity = ' + a + ' × ' + multiplier + ' = ' + answer + '.'
  } else if (topic.kind === 'interest') {
    const principal = 1000 + (index % 12) * 500
    const rate = 5 + (index % 6)
    const years = 1 + (index % 4)
    answer = formatNumber(principal * rate * years / 100)
    stem = 'Find the simple interest on ₹' + principal + ' at ' + rate + '% per annum for ' + years + ' year(s).'
    explanation = 'Simple interest = P × R × T / 100 = ' + principal + ' × ' + rate + ' × ' + years + ' / 100 = ₹' + answer + '.'
  } else if (topic.kind === 'average') {
    const values = [12, 20, 28, 36].map(value => value + index * 2)
    answer = formatNumber(values.reduce((sum, value) => sum + value, 0) / values.length)
    stem = 'Find the average of ' + values.join(', ') + '.'
    explanation = 'Average = (' + values.join(' + ') + ') / ' + values.length + ' = ' + answer + '.'
  } else if (topic.kind === 'series') {
    const first = 2 + (index % 11)
    const difference = 3 + (index % 9)
    const series = Array.from({ length: 5 }, (_, i) => first + i * difference)
    answer = formatNumber(first + 5 * difference)
    stem = 'Find the next number in the series: ' + series.join(', ') + ', ?'
    explanation = 'The common difference is ' + difference + '. The next term is ' + series[4] + ' + ' + difference + ' = ' + answer + '.'
  } else if (topic.kind === 'work') {
    const a = 6 + (index % 7)
    const b = 8 + ((index * 3) % 9)
    const numerator = a + b
    const denominator = a * b
    const gcd = (x, y) => y ? gcd(y, x % y) : x
    const divisor = gcd(numerator, denominator)
    answer = (numerator / divisor) + '/' + (denominator / divisor)
    stem = 'Worker A can complete a job in ' + a + ' days and worker B in ' + b + ' days. What fraction of the job can they complete together in one day?'
    explanation = 'Combined one-day work = 1/' + a + ' + 1/' + b + ' = (' + a + ' + ' + b + ') / (' + a + ' × ' + b + ') = ' + answer + '.'
    textMode = true
  } else {
    const word = wordFromIndex(index + 700)
    answer = shiftWord(word, 1)
    stem = 'In a code, each letter is replaced by the next letter in the alphabet. How is ' + word + ' written in that code?'
    explanation = 'Move each letter one position forward: ' + word + ' becomes ' + answer + '.'
    textMode = true
  }
  const options = makeOptions(answer, index, textMode)
  const correct = options.find(option => option.isCorrect)
  return {
    content_hash: 'mathmantra-seed-v1:' + topic.slug + ':' + index,
    topic_id: topic.id,
    subject_id: topic.subject_id,
    difficulty: ['easy', 'medium', 'hard'][index % 3],
    language: 'EN',
    stem,
    explanation,
    marks_centi: 100,
    negative_centi: 25,
    status: 'draft',
    options: options.map(({ id, label, option_text, position }) => ({ id, label, option_text, position })),
    correct_option_id: correct.id,
  }
}

function createPdf(lines) {
  const stream = 'BT\n/F1 16 Tf\n50 740 Td\n(' + lines[0] + ') Tj\n/F1 11 Tf\n0 -28 Td\n(' + lines[1] + ') Tj\nET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + 'endstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n' })
  const xref = Buffer.byteLength(pdf)
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
  offsets.slice(1).forEach(offset => { pdf += String(offset).padStart(10, '0') + ' 00000 n \n' })
  pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF'
  return Buffer.from(pdf)
}

async function ensureTest({ courseId, teacherId, title, type, duration, sections }) {
  const { data: found, error: findError } = await db.from('tests').select('*').eq('title', title).maybeSingle()
  if (findError) throw findError
  if (found?.status === 'published') return found
  const test = found ?? await upsertOne('tests', {
    course_id: courseId, title, description: 'Local demo assessment. Scores are calculated on the server.',
    type, duration_minutes: duration, max_attempts: 2, shuffle: true, status: 'draft', created_by: teacherId,
  }, 'id')
  const sectionRows = []
  for (let i = 0; i < sections.length; i += 1) {
    const section = sections[i]
    const { data: existingSection, error } = await db.from('test_sections').select('*').eq('test_id', test.id).eq('position', i).maybeSingle()
    if (error) throw error
    sectionRows.push(existingSection ?? await upsertOne('test_sections', { test_id: test.id, name: section.name, position: i }, 'id'))
  }
  for (let i = 0; i < sections.length; i += 1) {
    const section = sections[i]
    const sectionId = sectionRows[i].id
    const { data: existing, error } = await db.from('test_questions').select('question_id').eq('test_id', test.id).eq('section_id', sectionId)
    if (error) throw error
    const existingIds = new Set((existing ?? []).map(row => row.question_id))
    const rows = section.questionIds.filter(id => !existingIds.has(id)).map((questionId, position) => ({
      test_id: test.id, section_id: sectionId, question_id: questionId, position: existingIds.size + position,
    }))
    if (rows.length) {
      const { error: insertError } = await db.from('test_questions').insert(rows)
      if (insertError) throw insertError
    }
  }
  const { data: published, error: publishError } = await db.from('tests').update({ status: 'published' }).eq('id', test.id).select('*').single()
  if (publishError) throw publishError
  return published
}

async function main() {
  const [student, teacher] = await Promise.all([
    ensureUser('student@mathmantra.local', 'Demo Student', 'student'),
    ensureUser('teacher@mathmantra.local', 'Demo Teacher', 'teacher'),
    ensureUser('admin@mathmantra.local', 'Demo Admin', 'admin'),
  ])

  const course = await upsertOne('courses', {
    title: 'SSC CGL Foundation', slug: 'ssc-cgl-foundation', exam_family: 'SSC',
    description: 'A starter course covering quantitative aptitude, reasoning and exam practice.',
    status: 'published', created_by: teacher.id,
  }, 'slug')

  const quant = await upsertOne('subjects', { course_id: course.id, title: 'Quantitative Aptitude', slug: 'quantitative-aptitude', description: 'Core arithmetic and numerical ability.', position: 1, status: 'published' }, 'course_id,slug')
  const reasoning = await upsertOne('subjects', { course_id: course.id, title: 'Reasoning', slug: 'reasoning', description: 'Patterns, logic and analytical reasoning.', position: 2, status: 'published' }, 'course_id,slug')

  const topicSpecs = [
    { subject: quant, title: 'Percentages', slug: 'percentages', kind: 'percentage' },
    { subject: quant, title: 'Profit and Loss', slug: 'profit-and-loss', kind: 'profit' },
    { subject: quant, title: 'Ratio and Proportion', slug: 'ratio-and-proportion', kind: 'ratio' },
    { subject: quant, title: 'Simple Interest', slug: 'simple-interest', kind: 'interest' },
    { subject: quant, title: 'Averages', slug: 'averages', kind: 'average' },
    { subject: reasoning, title: 'Number Series', slug: 'number-series', kind: 'series' },
    { subject: quant, title: 'Time and Work', slug: 'time-and-work', kind: 'work' },
    { subject: reasoning, title: 'Coding and Decoding', slug: 'coding-and-decoding', kind: 'coding' },
  ]
  const topics = []
  for (const spec of topicSpecs) {
    const topic = await upsertOne('topics', {
      subject_id: spec.subject.id, title: spec.title, slug: spec.slug,
      description: 'Practice and revision for ' + spec.title + '.', position: topics.length + 1, status: 'published',
    }, 'subject_id,slug')
    topics.push({ ...spec, id: topic.id, subject_id: spec.subject.id })
  }

  const specs = topics.flatMap(topic => Array.from({ length: 25 }, (_, index) => ({ topic, index, question: buildQuestion(topic, index) })))
  const hashes = specs.map(item => item.question.content_hash)
  const existingQuestions = []
  for (let offset = 0; offset < hashes.length; offset += 40) {
    const { data, error } = await db.from('questions').select('id,content_hash,status').in('content_hash', hashes.slice(offset, offset + 40))
    if (error) throw error
    existingQuestions.push(...(data ?? []))
  }
  const questionMap = new Map(existingQuestions.map(row => [row.content_hash, row.id]))
  const missing = specs.filter(item => !questionMap.has(item.question.content_hash))
  if (missing.length) {
    const questionRows = missing.map(item => ({
      id: randomUUID(), subject_id: item.question.subject_id, topic_id: item.question.topic_id,
      difficulty: item.question.difficulty, language: item.question.language, stem: item.question.stem,
      explanation: item.question.explanation, marks_centi: item.question.marks_centi,
      negative_centi: item.question.negative_centi, content_hash: item.question.content_hash,
      status: 'draft', created_by: teacher.id,
    }))
    const { data: insertedQuestions, error: questionError } = await db.from('questions').insert(questionRows).select('id,content_hash')
    if (questionError) throw questionError
    const insertedMap = new Map(insertedQuestions.map(row => [row.content_hash, row.id]))
    const optionRows = []
    const keyRows = []
    for (const item of missing) {
      const questionId = insertedMap.get(item.question.content_hash)
      if (!questionId) throw new Error('Question insert did not return an ID')
      questionMap.set(item.question.content_hash, questionId)
      const options = item.question.options.map(option => ({ ...option, question_id: questionId }))
      optionRows.push(...options)
      const correct = item.question.options.find(option => option.id === item.question.correct_option_id)
      keyRows.push({ question_id: questionId, correct_option_id: correct.id })
    }
    const { error: optionsError } = await db.from('options').insert(optionRows)
    if (optionsError) throw optionsError
    const { error: keysError } = await db.from('question_keys').insert(keyRows)
    if (keysError) throw keysError
    const insertedIds = [...insertedMap.values()]
    for (let offset = 0; offset < insertedIds.length; offset += 40) {
      const { error: publishQuestionsError } = await db.from('questions').update({ status: 'published' }).in('id', insertedIds.slice(offset, offset + 40))
      if (publishQuestionsError) throw publishQuestionsError
    }
  }

  for (const row of existingQuestions ?? []) {
    if (row.status !== 'published') {
      const { error } = await db.from('questions').update({ status: 'published' }).eq('id', row.id)
      if (error) throw error
    }
  }

  const questionIdsByTopic = new Map()
  for (const topic of topics) {
    const ids = specs.filter(item => item.topic.slug === topic.slug).map(item => questionMap.get(item.question.content_hash))
    questionIdsByTopic.set(topic.slug, ids)
  }
  const quantIds = ['percentages','profit-and-loss','ratio-and-proportion','simple-interest','averages','time-and-work'].flatMap(slug => questionIdsByTopic.get(slug))
  const reasoningIds = ['number-series','coding-and-decoding'].flatMap(slug => questionIdsByTopic.get(slug))

  await ensureTest({
    courseId: course.id, teacherId: teacher.id, title: 'SSC CGL Mock Test 01', type: 'full', duration: 60,
    sections: [
      { name: 'Quantitative Aptitude', questionIds: quantIds.slice(0, 30) },
      { name: 'Reasoning', questionIds: reasoningIds.slice(0, 20) },
    ],
  })
  await ensureTest({
    courseId: course.id, teacherId: teacher.id, title: 'SSC CGL Quant Practice 01', type: 'sectional', duration: 35,
    sections: [{ name: 'Quantitative Aptitude', questionIds: quantIds.slice(30, 70) }],
  })

  const { error: enrollmentError } = await db.from('enrollments').upsert({ user_id: student.id, course_id: course.id, status: 'active' }, { onConflict: 'user_id,course_id' })
  if (enrollmentError) throw enrollmentError

  const videoTopic = topics[0]
  const { data: videoExists, error: videoFindError } = await db.from('videos').select('id').eq('topic_id', videoTopic.id).eq('title', 'Demo lesson: Percentages').maybeSingle()
  if (videoFindError) throw videoFindError
  if (!videoExists) {
    const { error } = await db.from('videos').insert({ topic_id: videoTopic.id, title: 'Demo lesson: Percentages (replace with your lecture)', youtube_id: 'M7lc1UVf-VE', status: 'published', created_by: teacher.id })
    if (error) throw error
  }

  const sessionRows = [
    { title: 'Demo live class — scheduled', status: 'scheduled', scheduled_at: new Date(Date.now() + 2 * 86400000).toISOString() },
    { title: 'Demo live class — live', status: 'live', scheduled_at: new Date().toISOString() },
    { title: 'Demo live class — ended', status: 'ended', scheduled_at: new Date(Date.now() - 2 * 86400000).toISOString() },
    { title: 'Demo live class — cancelled', status: 'cancelled', scheduled_at: new Date(Date.now() + 86400000).toISOString() },
  ]
  for (const session of sessionRows) {
    const { data: exists, error } = await db.from('live_sessions').select('id').eq('topic_id', videoTopic.id).eq('title', session.title).maybeSingle()
    if (error) throw error
    if (!exists) {
      const { error: insertError } = await db.from('live_sessions').insert({ ...session, topic_id: videoTopic.id, youtube_id: 'M7lc1UVf-VE', created_by: teacher.id })
      if (insertError) throw insertError
    }
  }

  const pdfPath = videoTopic.id + '/percentages-demo-notes.pdf'
  const pdf = createPdf(['MathMantra - Percentages', 'Demo notes file. Replace this with your own teaching material.'])
  const { error: uploadError } = await db.storage.from('course-resources').upload(pdfPath, pdf, { contentType: 'application/pdf', upsert: true })
  if (uploadError) throw uploadError
  const { data: resourceExists, error: resourceFindError } = await db.from('resources').select('id').eq('file_path', pdfPath).maybeSingle()
  if (resourceFindError) throw resourceFindError
  if (!resourceExists) {
    const { error } = await db.from('resources').insert({ topic_id: videoTopic.id, title: 'Percentages demo notes', file_path: pdfPath, size_bytes: pdf.length, content_type: 'application/pdf', status: 'published', created_by: teacher.id })
    if (error) throw error
  }

  const { data: announcementExists, error: announcementFindError } = await db.from('announcements').select('id').eq('course_id', course.id).eq('title', 'Welcome to MathMantra').maybeSingle()
  if (announcementFindError) throw announcementFindError
  if (!announcementExists) {
    const { error } = await db.from('announcements').insert({ course_id: course.id, title: 'Welcome to MathMantra', body: 'Your demo course is ready. Start with Percentages, then attempt the mock tests.', created_by: teacher.id })
    if (error) throw error
  }

  console.log('MathMantra local demo data is ready.')
  console.log('Course: SSC CGL Foundation')
  console.log('Questions: ' + questionMap.size + ' (200 expected)')
  console.log('Tests: SSC CGL Mock Test 01; SSC CGL Quant Practice 01')
  if (process.env.CI !== 'true') {
    console.log('Student: student@mathmantra.local / ' + demoPassword)
    console.log('Teacher: teacher@mathmantra.local / ' + demoPassword)
    console.log('Admin: admin@mathmantra.local / ' + demoPassword)
    console.log('These demo credentials are for local development only. Never use them in a public deployment.')
  } else {
    console.log('Demo users seeded for local integration tests; credentials are intentionally omitted from CI logs.')
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
