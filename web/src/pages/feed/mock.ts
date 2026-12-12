import type { FeedItem } from './types'

// Date inventate pentru A1, marcate is_test. Se înlocuiesc cu Supabase în A2.
// Clipuri video publice de test (MDN CC0 și samplelib), doar până avem bucket-ul `media`.
const MDN = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos'
const LIB = 'https://download.samplelib.com/mp4'

export const MOCK_FEED: FeedItem[] = [
  {
    id: 'ad-test-a', item_type: 'ad', video_url: `${LIB}/sample-5s.mp4`, thumb_url: null,
    handle: null, zone: null, e_score: null, variant: 'A', hook_emotion: 'explozie', pinned: true, is_test: true,
  },
  {
    id: 'clip-test-1', item_type: 'clip', video_url: `${MDN}/flower.mp4`, thumb_url: null,
    handle: '@ana', zone: 'main_stage', e_score: 0.87, variant: null, hook_emotion: null, pinned: false, is_test: true,
  },
  {
    id: 'clip-test-2', item_type: 'clip', video_url: `${MDN}/friday.mp4`, thumb_url: null,
    handle: '@mihai', zone: 'plaja', e_score: 0.41, variant: null, hook_emotion: null, pinned: false, is_test: true,
  },
  {
    id: 'ad-test-b', item_type: 'ad', video_url: `${LIB}/sample-10s.mp4`, thumb_url: null,
    handle: null, zone: null, e_score: null, variant: 'B', hook_emotion: 'energie', pinned: false, is_test: true,
  },
  {
    id: 'clip-test-3', item_type: 'clip', video_url: `${LIB}/sample-5s.mp4`, thumb_url: null,
    handle: '@ioana', zone: 'cafenea', e_score: 0.63, variant: null, hook_emotion: null, pinned: false, is_test: true,
  },
  {
    id: 'ad-test-c', item_type: 'ad', video_url: `${LIB}/sample-15s.mp4`, thumb_url: null,
    handle: null, zone: null, e_score: null, variant: 'C', hook_emotion: 'atmosfera', pinned: false, is_test: true,
  },
]
