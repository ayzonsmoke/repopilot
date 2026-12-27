import { npmLocks, lockLimit, oversized } from './npmLock'
import { contentFiles, maxSize, names, type Files, type Report } from './engine'
import { workspace, discover } from './workspace'
export type Directory = FileSystemDirectoryHandle & { keys: () => AsyncIterable<string> }
export const choose = (
  window as Window & { showDirectoryPicker?: () => Promise<Directory> }
).showDirectoryPicker?.bind(window)
async function read(file: File, name: string) {
  if (!contentFiles.includes(name)) return ''
  if (npmLocks.includes(name)) return file.size > lockLimit ? oversized : file.text()
  if (file.size > maxSize) throw Error(name + ' exceeds 1 MiB.')
  return file.text()
}
async function entries(dir: Directory) {
  const result = new Map<string, FileSystemHandle>()
  for await (const [name, handle] of (
    dir as Directory & { entries(): AsyncIterable<[string, FileSystemHandle]> }
  ).entries())
    result.set(name, handle)
  return result
}
async function readFolder(handles: Map<string, FileSystemHandle>) {
  const data: Files = {}
  for (const [name, handle] of handles) {
    if (name === 'node_modules' && handle.kind === 'directory') data.node_modules = ''
    if (names.includes(name) && handle.kind === 'file')
      data[name] = await read(await (handle as FileSystemFileHandle).getFile(), name)
  }
  return data
}
export async function fromDirectory(dir: Directory, include = true) {
  const data = await readFolder(await entries(dir))
  async function folder(path: string) {
    let current = dir
    try {
      if (path)
        for (const part of path.split('/'))
          current = (await current.getDirectoryHandle(part)) as Directory
      return current
    } catch (e) {
      if ((e as Error).name !== 'NotFoundError') throw e
    }
  }
  const members = include
    ? await discover(data, {
        async folders(path) {
          const d = await folder(path)
          return d
            ? [...(await entries(d))]
                .filter(([, h]) => h.kind === 'directory')
                .map(([name]) => name)
            : []
        },
        async member(path) {
          const d = await folder(path)
          if (!d) return
          const handles = await entries(d)
          if (handles.get('package.json')?.kind === 'file') return readFolder(handles)
        },
      })
    : new Map()
  return workspace(dir.name, data, members)
}
export async function fromList(list: FileList, include = true) {
  const grouped = new Map<string, Map<string, File>>()
  let root = ''
  for (const file of Array.from(list)) {
    const parts = file.webkitRelativePath.split('/')
    root = parts.shift()!
    let name = parts.pop()!
    const dep = parts.indexOf('node_modules')
    if (dep >= 0) {
      parts.length = dep
      name = 'node_modules'
    }
    if (!names.includes(name) && name !== 'node_modules') continue
    const path = parts.join('/')
    if (!grouped.has(path)) grouped.set(path, new Map())
    grouped.get(path)!.set(name, file)
  }
  async function load(path: string) {
    const data: Files = {}
    for (const [name, file] of grouped.get(path) || []) data[name] = await read(file, name)
    return data
  }
  const data = await load('')
  const members = include
    ? await discover(data, {
        async folders(path) {
          const prefix = path ? path + '/' : ''
          return [...grouped.keys()]
            .filter((key) => key.startsWith(prefix) && grouped.get(key)?.has('package.json'))
            .map((key) => key.slice(prefix.length))
        },
        async member(path) {
          if (grouped.get(path)?.has('package.json')) return load(path)
        },
      })
    : new Map()
  return workspace(root, data, members)
}
export function embedded(): Report | undefined {
  const data = document.querySelector<HTMLMetaElement>('meta[name="repopilot"]')?.content
  if (data)
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(data), (s) => s.charCodeAt(0))))
}
export function save(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
