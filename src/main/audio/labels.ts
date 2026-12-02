import type { BackendId } from '../../shared/types'

export const BACKEND_LABELS: Record<BackendId, string> = {
  coreaudio: 'Core Audio',
  'wasapi-shared': 'WASAPI Shared',
  'wasapi-exclusive': 'WASAPI Exclusive',
  asio: 'ASIO'
}

export const ASIO_ATTRIBUTION = 'ASIO is a registered trademark of Steinberg Media Technologies GmbH.'
