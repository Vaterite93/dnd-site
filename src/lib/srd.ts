import { useEffect, useState } from 'react'
import { get } from './store'
import type { MonsterStats } from './types'

export interface OfficialMonster {
  id: string
  title: string
  stats: MonsterStats
}

/** The credit line the licence asks for, wherever this text is shown. */
export const SRD_CREDIT = 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'

let loaded: OfficialMonster[] = []
let loading: Promise<OfficialMonster[]> | undefined

/** The official monsters, when a page has already loaded them. */
export const officialList = () => loaded

/**
 * The official monsters. They ship with the site rather than sitting in the
 * campaign's database, and load only when `wanted`, because the file is large.
 */
export function useOfficial(wanted: boolean): { list: OfficialMonster[]; failed: boolean } {
  const [list, setList] = useState(loaded)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!wanted) return
    let live = true
    loading ??= import('../data/srd-monsters.json').then((m) => (loaded = m.default as OfficialMonster[]))
    loading.then((l) => live && setList(l), () => { loading = undefined; if (live) setFailed(true) })
    return () => { live = false }
  }, [wanted])
  return { list: wanted ? list : [], failed }
}

export const isOfficial = (id: string) => id.startsWith('srd-')

/** Stat block of one of the DM's own monsters or an official one. */
export const monsterStats = (id: string, official: OfficialMonster[]): MonsterStats | undefined =>
  isOfficial(id) ? official.find((m) => m.id === id)?.stats : get('secrets', id)?.stats
