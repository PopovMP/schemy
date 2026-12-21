interface IStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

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

class HttpClient {
  public static get(url: string, callback: (res: string) => void): void {
    if (typeof window === 'undefined') HttpClient.nodeGet(url, callback)
    else HttpClient.browserGet(url, callback)
  }

  private static nodeGet(url: string, callback: (res: string) => void): void {
    const lib = url.startsWith('https:') ? require('node:https') : require('node:http')

    const request = lib.get(url, (response: any) => {
      if (response.statusCode !== 200) {
        response.resume()
        throw `Error: GET: ${url}, status code: ${response.statusCode}`
      }

      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => (body += chunk))
      response.on('end', () => callback(body))
    })

    request.on('error', (e: any) => {
      throw `Error: GET: ${url}, ${e.message}`
    })
  }

  private static browserGet(url: string, callback: (res: string) => void): void {
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`status code: ${response.status}`)

        return response.text()
      })
      .then((text) => callback(text))
      .catch((e: any) => {
        throw `Error: GET: ${url}, ${e.message}`
      })
  }
}

class IoService {
  public static get(url: string, callback: (res: string) => void): void {
    HttpClient.get(url, callback)
  }

  public static setItemToLocalStorage(key: string, item: any): void {
    try {
      if (typeof item === 'string') getLocalStorage().setItem(key, item)
      else getLocalStorage().setItem(key, JSON.stringify(item))
    } catch (e: any) {
      throw `Error: Set item to local storage: ${key}, ${e.message}`
    }
  }

  public static getItemFromLocalStorage(key: string): any {
    try {
      const value: any = getLocalStorage().getItem(key)
      return value && JSON.parse(value)
    } catch (e: any) {
      throw 'Error: Get item to local storage: ' + key + ', ' + e.message
    }
  }
}
