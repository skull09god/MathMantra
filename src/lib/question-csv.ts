export type ImportedQuestion = {
  topic: string
  question: string
  option_a: string
  option_b: string
  option_c: string
  option_d: string
  correct: 'A' | 'B' | 'C' | 'D'
  difficulty: 'easy' | 'medium' | 'hard'
  marks: number
  negative: number
  explanation: string
}

const REQUIRED = ['topic', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'correct'] as const

function parseCsvRecords(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i]
    if (char === '"') {
      if (quoted && csv[i + 1] === '"') { value += '"'; i += 1 }
      else quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(value.trim()); value = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && csv[i + 1] === '\n') i += 1
      row.push(value.trim())
      if (row.some(cell => cell.length > 0)) rows.push(row)
      row = []; value = ''
    } else value += char
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.')
  row.push(value.trim())
  if (row.some(cell => cell.length > 0)) rows.push(row)
  return rows
}

export function parseQuestionCsv(csv: string): ImportedQuestion[] {
  const records = parseCsvRecords(csv.replace(/^\uFEFF/, ''))
  if (records.length < 2) throw new Error('CSV must contain a header and at least one question.')
  const headers = records[0].map(value => value.toLowerCase().replace(/\s+/g, '_'))
  const missing = REQUIRED.filter(header => !headers.includes(header))
  if (missing.length) throw new Error('Missing required CSV columns: ' + missing.join(', '))
  if (records.length - 1 > 500) throw new Error('A single import can contain at most 500 questions.')

  return records.slice(1).map((cells, index) => {
    if (cells.length !== headers.length) throw new Error(`Row ${index + 2}: expected ${headers.length} columns, found ${cells.length}.`)
    const row = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ''])) as Record<string, string>
    const correct = row.correct.toUpperCase()
    const difficulty = (row.difficulty || 'medium').toLowerCase()
    const marks = Number(row.marks || 1)
    const negative = Number(row.negative || 0)
    const options = [row.option_a, row.option_b, row.option_c, row.option_d]
    if (!row.topic || !row.question) throw new Error(`Row ${index + 2}: topic and question are required.`)
    if (options.some(option => !option.trim()) || new Set(options.map(option => option.trim())).size !== 4)
      throw new Error(`Row ${index + 2}: provide four non-empty, distinct options.`)
    if (!['A', 'B', 'C', 'D'].includes(correct)) throw new Error(`Row ${index + 2}: correct must be A, B, C or D.`)
    if (!['easy', 'medium', 'hard'].includes(difficulty)) throw new Error(`Row ${index + 2}: difficulty must be easy, medium or hard.`)
    if (!Number.isFinite(marks) || marks < 0 || marks > 1000 || !Number.isFinite(negative) || negative < 0 || negative > 1000)
      throw new Error(`Row ${index + 2}: marks and negative must be between 0 and 1000.`)
    return {
      topic: row.topic, question: row.question, option_a: row.option_a, option_b: row.option_b,
      option_c: row.option_c, option_d: row.option_d, correct: correct as ImportedQuestion['correct'],
      difficulty: difficulty as ImportedQuestion['difficulty'], marks, negative, explanation: row.explanation || '',
    }
  })
}

export const QUESTION_CSV_TEMPLATE = [
  'topic,question,option_a,option_b,option_c,option_d,correct,difficulty,marks,negative,explanation',
  '"Percentages","What is 25% of 200?","25","40","50","75","C","easy","1","0.25","Multiply 200 by 0.25."',
].join('\n')
