import { createAliasHandler } from '@alias/next'
import config from '@/alias.config'

export const { GET, POST } = createAliasHandler(config)
