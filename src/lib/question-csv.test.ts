import { describe, expect, it } from 'vitest'
import { parseQuestionCsv } from './question-csv'

const csv = `topic,question,option_a,option_b,option_c,option_d,correct,difficulty,marks,negative,explanation
"Percentages","What is 25% of 200?","25","40","50","75","C","easy","1","0.25","Multiply 200 by 0.25."`

describe('parseQuestionCsv', () => {
  it('parses quoted CSV fields and scoring settings', () => {
    const rows = parseQuestionCsv(csv)
    expect(rows).toHaveLength(1)
    expect(rows[0].correct).toBe('C')
    expect(rows[0].marks).toBe(1)
    expect(rows[0].explanation).toContain('Multiply')
  })
  it('preserves quoted multiline question text', () => {
    const multiline = csv.replace('What is 25% of 200?', 'What is 25%\nof 200?')
    expect(parseQuestionCsv(multiline)[0].question).toContain('\n')
  })
  it('rejects missing columns and malformed rows', () => {
    expect(() => parseQuestionCsv('topic,question\nA,B')).toThrow('Missing required')
    expect(() => parseQuestionCsv(csv + '\nA,B')).toThrow('expected')
  })
  it('rejects duplicate answer options', () => {
    expect(() => parseQuestionCsv(csv.replace('"75"', '"50"'))).toThrow('distinct options')
  })
})
