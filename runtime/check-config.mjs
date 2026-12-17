import { readConfig } from './config.mjs'

readConfig(process.env)

console.log('Environment configuration is valid')
