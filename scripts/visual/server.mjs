#!/usr/bin/env node
/**
 * Visual harness server: serves a page that loads dist/client.js against an
 * in-memory copy of demo data. It exercises the real HTTP layer and all
 * application use cases, but never touches ~/Taskboard.
 *
 *   npm run build
 *   node scripts/visual/server.mjs
 *   open http://127.0.0.1:7420/?view=home
 *
 * React UMD files are not vendored; download react@18 and react-dom@18 UMD
 * builds into this folder (see README.md).
 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boardConfig } from '../../dist/src/application/config-view.js'
import { createHttpApi } from '../../dist/src/adapters/in/http-api.js'
import { createAddComment } from '../../dist/src/application/use-cases/add-comment.js'
import { createCreateCard } from '../../dist/src/application/use-cases/create-card.js'
import { createCreateFromTemplate } from '../../dist/src/application/use-cases/create-from-template.js'
import { createCreateProject } from '../../dist/src/application/use-cases/create-project.js'
import { createGetBadge } from '../../dist/src/application/use-cases/get-badge.js'
import { createGetHome } from '../../dist/src/application/use-cases/get-home.js'
import { createListBoard } from '../../dist/src/application/use-cases/list-board.js'
import { createListEvents } from '../../dist/src/application/use-cases/list-events.js'
import { createUpdateCard } from '../../dist/src/application/use-cases/update-card.js'
import { createUpdateProject } from '../../dist/src/application/use-cases/update-project.js'
import {
  demoCards,
  demoEvents,
  demoProjects,
  demoTemplates,
  NOW,
  TODAY,
} from './demo-data.mjs'

const DIR = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(DIR, '../..')
const PORT = Number(process.env.PORT ?? 7420)
const ME = '我'

const cards = new Map(demoCards().map((card) => [card.id, card]))
const projects = new Map(demoProjects().map((project) => [project.id, project]))
let templates = [...demoTemplates()]
let events = [...demoEvents()]
let cardSeq = 100
let projectSeq = 100

const cardRepo = {
  async listAll() { return [...cards.values()] },
  async listByProject(projectId) { return [...cards.values()].filter((card) => card.projectId === projectId) },
  async get(id) { return cards.get(id) ?? null },
  async save(card) { cards.set(card.id, card) },
}

const projectRepo = {
  async list() { return [...projects.values()] },
  async get(id) { return projects.get(id) ?? null },
  async save(project) { projects.set(project.id, project) },
}

const templateRepo = {
  async list() { return [...templates] },
}

const eventStore = {
  async append(event) { events.push(event) },
  async listForCard(cardId) { return events.filter((event) => event.cardId === cardId) },
}

const deps = {
  cards: cardRepo,
  projects: projectRepo,
  templates: templateRepo,
  events: eventStore,
  clock: { now: () => NOW, today: () => TODAY },
  ids: {
    cardId: () => 'c_new' + String((cardSeq += 1)),
    projectId: () => 'p_new' + String((projectSeq += 1)),
    subtaskId: () => 's' + String(Date.now()),
    commentId: () => 'cm' + String(Date.now()),
  },
  warn: (message) => console.warn(message),
}

const api = createHttpApi({
  listBoard: createListBoard(deps),
  createCard: createCreateCard(deps),
  updateCard: createUpdateCard(deps),
  createProject: createCreateProject(deps),
  updateProject: createUpdateProject(deps),
  addComment: createAddComment(deps),
  listEvents: createListEvents(deps),
  getHome: createGetHome(deps),
  createFromTemplate: createCreateFromTemplate(deps),
  getBadge: createGetBadge(deps),
  me: ME,
})

/** Each page load starts from the same demo state, so screenshots are stable. */
function resetDemo() {
  cards.clear()
  for (const card of demoCards()) cards.set(card.id, card)
  projects.clear()
  for (const project of demoProjects()) projects.set(project.id, project)
  templates = [...demoTemplates()]
  events = [...demoEvents()]
  cardSeq = 100
  projectSeq = 100
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

async function serveFile(res, path) {
  try {
    const body = await readFile(path)
    res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (url.pathname.startsWith('/api/taskboard/')) {
    const route = api.routes.find((entry) => entry.path === url.pathname)
    if (route === undefined || !('handler' in route)) {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ code: 'not-found', message: 'no route' }))
      return
    }
    await route.handler(req, res)
    return
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    resetDemo()
    await serveFile(res, join(DIR, 'index.html'))
    return
  }
  if (url.pathname === '/client.js') {
    await serveFile(res, join(ROOT, 'dist', 'client.js'))
    return
  }
  if (url.pathname === '/config.json') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(boardConfig(ME)))
    return
  }
  const name = url.pathname.replace(/^\/+/, '')
  if (name.length === 0 || name.includes('..') || name.includes('/')) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
    return
  }
  await serveFile(res, join(DIR, name))
})

server.listen(PORT, '127.0.0.1', () => {
  console.log('visual harness: http://127.0.0.1:' + String(PORT) + '/')
})
