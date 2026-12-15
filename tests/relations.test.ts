import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { extractRelations, RELATION_PROPS } from '../src/lib/relations'
import type { WikidataEntity } from '../src/lib/types'

function loadEntity(name: string): WikidataEntity {
  const raw = JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf-8'))
  return Object.values(raw.entities)[0] as WikidataEntity
}

function itemClaim(targetId: string) {
  return { mainsnak: { snaktype: 'value', datavalue: { type: 'wikibase-entityid', value: { id: targetId } } } }
}

describe('RELATION_PROPS', () => {
  it('has the 36 agreed properties in 5 groups', () => {
    expect(Object.keys(RELATION_PROPS)).toHaveLength(36)
    expect(new Set(Object.values(RELATION_PROPS).map((p) => p.group))).toEqual(
      new Set(['people', 'place', 'org', 'work', 'maker']),
    )
    expect(RELATION_PROPS.P607).toEqual({ label: '참전', group: 'work' })
    expect(RELATION_PROPS.P84).toEqual({ label: '건축가', group: 'maker' })
  })
})

describe('extractRelations', () => {
  it('extracts only listed props', () => {
    const rels = extractRelations(loadEntity('entity-yisunsin.json'))
    expect(rels.length).toBeGreaterThan(0)
    for (const r of rels) expect(RELATION_PROPS[r.prop]).toBeDefined()
    expect(rels.filter((r) => r.prop === 'P607').length).toBeGreaterThan(0)
  })

  it('skips non-item values', () => {
    const rels = extractRelations(loadEntity('entity-sejong.json'), 1000)
    expect(rels.some((r) => r.prop === 'P569')).toBe(false)
    for (const r of rels) expect(r.targetId).toMatch(/^Q\d+$/)
  })

  it('caps at 20 spread across groups', () => {
    const rels = extractRelations(loadEntity('entity-sejong.json'))
    expect(rels).toHaveLength(20)
    const groups = new Set(rels.map((r) => r.group))
    expect(groups).toEqual(new Set(['people', 'place', 'org', 'work']))
  })

  it('keeps everything when under the cap', () => {
    expect(extractRelations(loadEntity('entity-eiffel.json'))).toHaveLength(12)
  })

  it('dedupes same target and prop', () => {
    const entity: WikidataEntity = {
      id: 'Q1',
      labels: {},
      descriptions: {},
      sitelinks: {},
      claims: { P40: [itemClaim('Q2'), itemClaim('Q2'), itemClaim('Q3')] },
    }
    expect(extractRelations(entity).map((r) => r.targetId)).toEqual(['Q2', 'Q3'])
  })

  it('ignores claims without a value', () => {
    const entity: WikidataEntity = {
      id: 'Q1',
      labels: {},
      descriptions: {},
      sitelinks: {},
      claims: { P22: [{ mainsnak: { snaktype: 'somevalue' } }] },
    }
    expect(extractRelations(entity)).toEqual([])
  })
})
