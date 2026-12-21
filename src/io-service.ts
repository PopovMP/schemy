interface IStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

// Node fallback: keeps cached libraries in a JSON file next to the process.
class FileLocalStorage implements IStorage {
  private readonly dirPath: string
  private readonly filePath: string

  constructor(dirPath: string) {
    this.dirPath = dirPath
    this.filePath = dirPath + '/storage.json'
  }

  public getItem(key: string): string | null {
    const storage = this.readStorage()
    return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null
  }

  public setItem(key: string, value: string): void {
    const storage = this.readStorage()
    storage[key] = String(value)
    this.writeStorage(storage)
  }

  private readStorage(): Record<string, string> {
    const fs = require('node:fs')

    if (!fs.existsSync(this.filePath)) return {}

    const text = fs.readFileSync(this.filePath, 'utf8')
    if (text.trim().length === 0) return {}

    try {
      const parsed = JSON.parse(text)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }

  private writeStorage(storage: Record<string, string>): void {
    const fs = require('node:fs')
    fs.mkdirSync(this.dirPath, { recursive: true })
    fs.writeFileSync(this.filePath, JSON.stringify(storage, null, 2), 'utf8')
  }
}

let localStorageLib: IStorage | null = null

function getLocalStorage(): IStorage {
  if (localStorageLib) return localStorageLib

  if (typeof window !== 'undefined' && window.localStorage) localStorageLib = window.localStorage
  else localStorageLib = new FileLocalStorage('./schemy-local-storage')

  return localStorageLib
}

type FetchSuccess = (text: string) => void
type FetchFailure = (message: string) => void

class HttpClient {
  public static get(url: string, onSuccess: FetchSuccess, onError: FetchFailure): void {
    if (typeof window === 'undefined') HttpClient.nodeGet(url, onSuccess, onError)
    else HttpClient.browserGet(url, onSuccess, onError)
  }

  private static nodeGet(url: string, onSuccess: FetchSuccess, onError: FetchFailure): void {
    const lib = url.startsWith('https:') ? require('node:https') : require('node:http')

    const request = lib.get(url, { agent: false }, (response: any) => {
      if (response.statusCode !== 200) {
        response.resume()
        onError(`Error: GET: ${url}, status code: ${response.statusCode}`)
        return
      }

      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => (body += chunk))
      response.on('end', () => onSuccess(body))
    })

    request.on('error', (e: any) => onError(`Error: GET: ${url}, ${e.message}`))
  }

  private static browserGet(url: string, onSuccess: FetchSuccess, onError: FetchFailure): void {
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`status code: ${response.status}`)

        return response.text()
      })
      .then((text) => onSuccess(text))
      .catch((e: any) => onError(`Error: GET: ${url}, ${e.message}`))
  }
}

class IoService {
  public static get(url: string, onSuccess: FetchSuccess, onError: FetchFailure): void {
    HttpClient.get(url, onSuccess, onError)
  }

  public static setItemToLocalStorage(key: string, item: any): void {
    try {
      getLocalStorage().setItem(key, JSON.stringify(item))
    } catch (e: any) {
      throw `Error: Set item to local storage: ${key}, ${e.message}`
    }
  }

  public static getItemFromLocalStorage(key: string): any {
    try {
      const value: string | null = getLocalStorage().getItem(key)
      return value === null ? null : JSON.parse(value)
    } catch (e: any) {
      throw 'Error: Get item to local storage: ' + key + ', ' + e.message
    }
  }
}
