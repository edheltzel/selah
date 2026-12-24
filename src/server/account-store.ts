import {DatabaseSync} from 'node:sqlite'
import {chmodSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {z} from 'zod'
import {library, type Update} from '../shared/account-contract.ts'
import type {Study} from '../shared/study.ts'

const passwordRow=z.strictObject({name:z.string(),salt:z.string(),hash:z.instanceof(Uint8Array)})
const storedLibrary=z.strictObject({name:z.string(),study:z.string(),revision:z.int().nonnegative()})

export class AccountStore {
  private readonly db: DatabaseSync

  constructor(filename: 'accounts.sqlite'|'development.sqlite') {
    const home=process.env.SELAH_HOME || join(homedir(),'Library','Application Support','Selah')
    mkdirSync(home,{recursive:true,mode:0o700})
    const path=join(home,filename)
    this.db=new DatabaseSync(path)
    chmodSync(path,0o600)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        name TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT NOT NULL, hash BLOB NOT NULL,
        study TEXT NOT NULL, revision INTEGER DEFAULT 0 NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, name TEXT REFERENCES users(name), expires INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    `)
  }

  close(): void {
    this.db.close()
  }

  password(name:string): z.infer<typeof passwordRow> | undefined {
    const row=this.db.prepare('SELECT name,salt,hash FROM users WHERE name=?').get(name)
    return row && passwordRow.parse(row)
  }

  beginSession(name:string,token:string,expires:number,previous:string,signup?:{salt:string,hash:Uint8Array,study:Study}): boolean {
    const db=this.db
    db.exec('BEGIN IMMEDIATE')
    try {
      if (signup) {
        const {salt,hash,study}=signup
        const result=db.prepare('INSERT INTO users(name,salt,hash,study) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING')
          .run(name,salt,hash,JSON.stringify(study))
        if (!result.changes) {
          db.exec('ROLLBACK')
          return false
        }
      }
      this.signout(previous)
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
      db.prepare('INSERT INTO sessions(token,name,expires) VALUES(?,?,?)').run(token,name,expires)
      db.exec('COMMIT')
      return true
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  signout(token:string): void {
    this.db.prepare('DELETE FROM sessions WHERE token=?').run(token)
  }

  load(token:string): z.infer<typeof library> | undefined {
    const row=this.db.prepare('SELECT name,revision,study FROM users JOIN sessions USING(name) WHERE token=? AND expires>?')
      .get(token,Date.now())
    if (!row) return
    const {name,revision,study}=storedLibrary.parse(row)
    return library.parse({username:name,revision,study:JSON.parse(study)})
  }

  save(token:string,{revision,study}:Update): 'saved'|'expired'|'conflict' {
    const result=this.db.prepare(`
      UPDATE users SET study=?,revision=revision+1
      WHERE name=(SELECT name FROM sessions WHERE token=? AND expires>?) AND revision=?
    `).run(JSON.stringify(study),token,Date.now(),revision)
    if (result.changes) return 'saved'
    const active=this.db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(token,Date.now())
    return active?'conflict':'expired'
  }
}
