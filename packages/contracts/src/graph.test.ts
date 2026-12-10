import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tierRouteSchema } from './graph.ts'

const comfy = {
  tier: 'image' as const,
  mode: 'local' as const,
  target: 'http://127.0.0.1:8188',
  concurrency: 1,
  model: 'sd15/v1-5-pruned-emaonly.safetensors',
  imageEndpoint: 'comfy' as const,
}

test('comfy parses on a local image route and fails on text, vision, and OpenRouter', () => {
  assert.equal(tierRouteSchema.safeParse(comfy).success, true)
  assert.equal(tierRouteSchema.safeParse({ ...comfy, tier: 'text' }).success, false)
  assert.equal(tierRouteSchema.safeParse({ ...comfy, tier: 'vision' }).success, false)
  assert.equal(
    tierRouteSchema.safeParse({
      tier: 'image',
      mode: 'openrouter',
      target: 'author/model',
      concurrency: null,
      model: comfy.model,
      imageEndpoint: 'comfy',
    }).success,
    false,
  )
  assert.equal(tierRouteSchema.safeParse({ ...comfy, model: '' }).success, false)
  assert.equal(tierRouteSchema.safeParse({ ...comfy, model: '   ' }).success, false)
  assert.equal(tierRouteSchema.safeParse({ ...comfy, model: null }).success, false)
  assert.equal(tierRouteSchema.safeParse({ ...comfy, imageEndpoint: 'images', model: null }).success, true)
  assert.equal(
    tierRouteSchema.safeParse({
      tier: 'text',
      mode: 'local',
      target: 'http://127.0.0.1:11434/v1',
      concurrency: 1,
      model: 'local',
      imageEndpoint: null,
    }).success,
    true,
  )
})
