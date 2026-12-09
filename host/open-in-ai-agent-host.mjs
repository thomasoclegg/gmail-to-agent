#!/usr/bin/env node
// Optional local Native Messaging companion host for Open in AI Agent (v1.7.6).
// Zero external dependencies. Receives one JSON message on stdin (32-bit LE length prefix),
// checks installed desktop/CLI agents or spawns requested agent sessions, and replies on stdout.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const VERSION = '1.7.6';
const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
const MAX_SEPARATE_URLS = 10;
const MAX_SESSIONS = MAX_SEPARATE_URLS;
const SAFE_DEEP_LINK = /^(?:claude:\/\/code\/new|codex:\/\/threads\/new)(?:\?[A-Za-z0-9_.!~*'()%&=-]*)?$/;

function nvmBinDirs() {
  try {
    const base = path.join(HOME, '.nvm', 'versions', 'node');
    if (!fs.existsSync(base)) return [];
    return fs
      .readdirSync(base)
      .sort()
      .reverse()
      .map((v) => path.join(base, v, 'bin'));
  } catch {
    return [];
  }
}

const EXTRA_PATHS = IS_WIN
  ? [
      path.join(process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local'), 'Programs', 'Antigravity', 'bin'),
      path.join(process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming'), 'npm'),
      path.join(HOME, '.local', 'bin'),
      path.join(HOME, '.claude', 'local'),
    ]
  : [
      path.join(HOME, '.local', 'bin'),
      path.join(HOME, '.claude', 'local'),
      path.join(HOME, '.npm-global', 'bin'),
      path.join(HOME, '.volta', 'bin'),
      path.join(HOME, '.asdf', 'shims'),
      path.join(HOME, '.local', 'share', 'fnm', 'aliases', 'default', 'bin'),
      ...nvmBinDirs(),
      '/opt/homebrew/bin',
      '/usr/local/bin',
    ];

const shellCache = new Map();

function findBinary(names, allowShell = true) {
  const dirs = [...EXTRA_PATHS, ...(process.env.PATH || '').split(path.delimiter)].filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const name of names) {
    if (path.isAbsolute(name) && fs.existsSync(name)) return name;
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, name + ext);
        try {
          if (fs.statSync(candidate).isFile()) return candidate;
        } catch {
          // Keep looking.
        }
      }
    }
    if (allowShell && process.platform !== 'win32' && /^[a-z0-9_-]+$/i.test(name)) {
      if (shellCache.has(name)) {
        const hit = shellCache.get(name);
        if (hit) return hit;
        continue;
      }
      const shell = process.env.SHELL && fs.existsSync(process.env.SHELL) ? process.env.SHELL : '/bin/sh';
      const r = spawnSync(shell, ['-lc', `command -v ${name}`], { encoding: 'utf8', timeout: 1500 });
      const resolved = (r.stdout || '').trim().split('\n').pop()?.trim();
      const valid = r.status === 0 && resolved && path.isAbsolute(resolved) && fs.existsSync(resolved) ? resolved : null;
      shellCache.set(name, valid);
      if (valid) return valid;
    }
  }
  return null;
}

function findMacApp(candidates) {
  if (process.platform !== 'darwin') return null;
  for (const app of candidates) {
    try {
      if (fs.statSync(app).isDirectory()) return app;
    } catch {
      // Keep looking.
    }
  }
  return null;
}

function detectAgents() {
  const macAntigravity = findMacApp([
    '/Applications/Antigravity.app',
    path.join(HOME, 'Applications', 'Antigravity.app'),
    '/Applications/Gemini.app',
    path.join(HOME, 'Applications', 'Gemini.app'),
  ]);
  return {
    antigravity: macAntigravity || findBinary(['agy']),
    'gemini-cli': findBinary(['gemini']),
    'claude-code': findBinary(['claude']),
    codex: findBinary(['codex']),
  };
}

const shQuote = (s) => `'${String(s ?? '').replace(/'/g, `'\\''`)}'`;

// Expands ~/ and verifies an explicit folder is an existing directory; otherwise creates an isolated empty workspace
// in os.tmpdir() rather than exposing $HOME to --add-dir or cwd.
function resolveWorkingFolder(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return { ok: true, folder: fs.mkdtempSync(path.join(os.tmpdir(), 'open-in-ai-agent-work-')), explicit: false };
  }
  const expanded = trimmed === '~' ? HOME : trimmed.startsWith('~/') ? path.join(HOME, trimmed.slice(2)) : trimmed;
  if (!path.isAbsolute(expanded)) {
    return { ok: false, error: 'Working folder in Settings must be an absolute path (for example ~/Projects/app).' };
  }
  try {
    if (fs.statSync(expanded).isDirectory()) return { ok: true, folder: expanded, explicit: true };
  } catch {}
  return { ok: false, error: `Working folder not found: ${expanded}` };
}

const AUTO_START_LIMIT =
  'You start before I have read this, so until I reply, keep all work read-only (including in any child session you spawn): write no files, even in your working folder.';

function writePromptFile(prompt, index, ensureAutoStartLimit = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'open-in-ai-agent-'));
  const file = path.join(dir, `prompt-${index + 1}.txt`);
  let text = String(prompt ?? '');
  if (ensureAutoStartLimit && !text.includes(AUTO_START_LIMIT)) text = `${text}\n\n${AUTO_START_LIMIT}`;
  const safeText = text.startsWith('-') ? `\n${text}` : text;
  fs.writeFileSync(file, safeText, { encoding: 'utf8', mode: 0o600 });
  return { dir, file };
}

function buildShellCommand(agent, bin, folder, session, index) {
  const { dir, file } = writePromptFile(session.prompt, index, agent === 'antigravity');
  const title = String(session.subject || agent).replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 80);
  const setTitle = `printf '\\033]0;%s\\007' ${shQuote(title)}`;
  const cd = `cd ${shQuote(folder)}`;
  const cleanup = `rm -rf ${shQuote(dir)}`;
  if (agent === 'antigravity') {
    return {
      dir,
      cmd: `${setTitle}; ${cd} && PROMPT="$(cat ${shQuote(file)})"; ${cleanup}; exec ${shQuote(bin)} --add-dir ${shQuote(folder)} -i "$PROMPT"`,
    };
  }
  if (agent === 'gemini-cli') {
    return {
      dir,
      cmd: `${setTitle}; ${cd} && PROMPT="$(cat ${shQuote(file)})"; ${cleanup}; exec ${shQuote(bin)} -i "$PROMPT"`,
    };
  }
  if (agent === 'claude-code') {
    const nameArg = title ? ` -n ${shQuote(title)}` : '';
    return {
      dir,
      cmd: `${setTitle}; ${cd} && PROMPT="$(cat ${shQuote(file)})"; ${cleanup}; exec ${shQuote(bin)}${nameArg} -- "$PROMPT"`,
    };
  }
  if (agent === 'codex') {
    return {
      dir,
      cmd: `${setTitle}; ${cd} && PROMPT="$(cat ${shQuote(file)})"; ${cleanup}; exec ${shQuote(bin)} -- "$PROMPT"`,
    };
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return null;
}

const psQuote = (s) => `'${String(s ?? '').replace(/'/g, "''")}'`;

function buildWindowsPowerShell(agent, bin, folder, session, index) {
  const { dir, file } = writePromptFile(session.prompt, index, agent === 'antigravity');
  const title = String(session.subject || agent).replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 80);
  let invoke = `& ${psQuote(bin)} -- $p`;
  if (agent === 'antigravity') invoke = `& ${psQuote(bin)} --add-dir ${psQuote(folder)} -i $p`;
  else if (agent === 'gemini-cli') invoke = `& ${psQuote(bin)} -i $p`;
  else if (agent === 'claude-code' && title) invoke = `& ${psQuote(bin)} -n ${psQuote(title)} -- $p`;
  const ps = [
    `$Host.UI.RawUI.WindowTitle = ${psQuote(title)}`,
    `Set-Location -LiteralPath ${psQuote(folder)}`,
    `$p = [System.IO.File]::ReadAllText(${psQuote(file)}, [System.Text.Encoding]::UTF8)`,
    `Remove-Item -LiteralPath ${psQuote(dir)} -Recurse -Force -ErrorAction SilentlyContinue`,
    invoke,
  ].join('; ');
  return { dir, encoded: Buffer.from(ps, 'utf16le').toString('base64') };
}

function openInWindowsPowerShell(encoded) {
  try {
    const child = spawn('powershell.exe', ['-NoLogo', '-NoExit', '-EncodedCommand', encoded], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

const asQuote = (s) => `"${String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function openInTerminal(posixCommand) {
  if (!posixCommand) return false;
  // Wrap in /bin/sh -c so login shells such as fish or tcsh still execute strict POSIX syntax cleanly.
  const wrapped = `/bin/sh -c ${shQuote(posixCommand)}`;
  if (process.platform === 'darwin') {
    const script = `tell application "Terminal"\n  activate\n  do script ${asQuote(wrapped)}\nend tell`;
    // 30 s timeout allows macOS's first-run "Chrome wants access to control Terminal" Automation dialog.
    const r = spawnSync('/usr/bin/osascript', ['-e', script], { stdio: 'ignore', timeout: 30000 });
    return r.status === 0;
  }
  if (process.platform === 'linux') {
    for (const [term, args] of [
      ['x-terminal-emulator', ['-e', '/bin/sh', '-c', posixCommand]],
      ['ptyxis', ['--', '/bin/sh', '-c', posixCommand]],
      ['kgx', ['--', '/bin/sh', '-c', posixCommand]],
      ['gnome-terminal', ['--', '/bin/sh', '-c', posixCommand]],
      ['konsole', ['-e', '/bin/sh', '-c', posixCommand]],
      ['xfce4-terminal', ['-x', '/bin/sh', '-c', posixCommand]],
      ['kitty', ['/bin/sh', '-c', posixCommand]],
      ['alacritty', ['-e', '/bin/sh', '-c', posixCommand]],
      ['wezterm', ['start', '--', '/bin/sh', '-c', posixCommand]],
      ['xterm', ['-e', '/bin/sh', '-c', posixCommand]],
    ]) {
      if (findBinary([term], false)) {
        spawn(term, args, { detached: true, stdio: 'ignore' }).unref();
        return true;
      }
    }
    return false;
  }
  return false;
}

function inAntigravityMode() {
  if (process.platform !== 'darwin') return true;
  try {
    const r = spawnSync('/usr/bin/defaults', ['read', 'com.google.GeminiMacOS'], { encoding: 'utf8', timeout: 1500 });
    const modes = [...(r.stdout || '').matchAll(/_appMode"\s*=\s*(\w+)/g)].map((m) => m[1]);
    return modes.length === 0 || modes.includes('code');
  } catch {
    return true;
  }
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function openDeepLinkUrl(url) {
  if (typeof url !== 'string' || !SAFE_DEEP_LINK.test(url)) return false;
  if (process.platform === 'darwin') {
    return spawnSync('/usr/bin/open', [url], { stdio: 'ignore', timeout: 4000 }).status === 0;
  }
  if (IS_WIN) {
    return (
      spawnSync('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
        stdio: 'ignore',
        timeout: 4000,
        windowsHide: true,
      }).status === 0
    );
  }
  if (process.platform === 'linux' && findBinary(['xdg-open'], false)) {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    return true;
  }
  return false;
}

function openAntigravityDesktop(bin, combined) {
  spawnSync('/usr/bin/pbcopy', [], { input: Buffer.from(combined, 'utf8'), timeout: 4000 });
  const isGeminiApp = /gemini\.app$/i.test(bin);
  const needsToggle = isGeminiApp && !inAntigravityMode();
  spawnSync('/usr/bin/open', ['-a', bin], { stdio: 'ignore', timeout: 4000 });
  const script = isGeminiApp
    ? [
        'tell application id "com.google.GeminiMacOS" to activate',
        'delay 0.3',
        'tell application "System Events"',
        '  tell process "Gemini"',
        '    set frontmost to true',
        '    if (count of windows) is 0 then',
        '      try',
        '        click menu item "Open App" of menu "File" of menu bar 1',
        '        delay 0.5',
        '      end try',
        '    end if',
        ...(needsToggle
          ? [
              '    click menu item "Toggle Antigravity" of menu "View" of menu bar 1',
              '    delay 0.8',
            ]
          : []),
        '    repeat 10 times',
        '      try',
        '        if enabled of menu item "New Chat" of menu "File" of menu bar 1 then exit repeat',
        '      end try',
        '      delay 0.15',
        '    end repeat',
        '    click menu item "New Chat" of menu "File" of menu bar 1',
        '    delay 0.5',
        '    try',
        '      click menu item "Paste" of menu "Edit" of menu bar 1',
        '    on error',
        '      keystroke "v" using command down',
        '    end try',
        '  end tell',
        'end tell',
      ].join('\n')
    : [
        `tell application (POSIX file ${asQuote(bin)} as text) to activate`,
        'delay 0.3',
        'tell application "System Events"',
        '  tell process "Antigravity"',
        '    set frontmost to true',
        '    try',
        '      click menu item "New Conversation" of menu "File" of menu bar 1',
        '    on error',
        '      try',
        '        click menu item "New Chat" of menu "File" of menu bar 1',
        '      on error',
        '        keystroke "o" using {command down, shift down}',
        '      end try',
        '    end try',
        '    delay 0.5',
        '    try',
        '      click menu item "Paste" of menu "Edit" of menu bar 1',
        '    on error',
        '      keystroke "v" using command down',
        '    end try',
        '  end tell',
        'end tell',
      ].join('\n');
  const r = spawnSync('/usr/bin/osascript', ['-e', script], { encoding: 'utf8', timeout: 8000 });
  if (r.status === 0) {
    return { ok: true, mode: 'filledAntigravity', launched: 1, binary: bin };
  }
  if (/assistive|not allowed|1002|-1719|-25211/i.test(r.stderr || '')) {
    spawnSync('/usr/bin/open', ['x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'], {
      stdio: 'ignore',
      timeout: 3000,
    });
    return { ok: true, mode: 'needsAccessibility', launched: 1, binary: bin };
  }
  return {
    ok: true,
    mode: needsToggle ? 'pasteSwitchAntigravity' : 'pasteAntigravity',
    launched: 1,
    binary: bin,
  };
}

function handleMessage(msg) {
  const agents = detectAgents();
  if (msg?.action === 'ping') {
    return { ok: true, version: VERSION, platform: process.platform, agents };
  }
  if (msg?.action === 'focusApp') {
    if (IS_WIN) return { ok: false };
    const bin = agents[String(msg.agent || '')];
    if (!bin || !bin.endsWith('.app')) return { ok: false };
    const text = typeof msg.prompt === 'string' ? msg.prompt : '';
    return text ? openAntigravityDesktop(bin, text) : { ok: true, mode: 'pasteAntigravity' };
  }
  if (msg?.action === 'openUrls') {
    const urls = Array.isArray(msg.urls) ? msg.urls.slice(0, MAX_SEPARATE_URLS) : [];
    const valid = urls.filter((u) => typeof u === 'string' && SAFE_DEEP_LINK.test(u));
    if (!valid.length || valid.length !== urls.length) {
      return { ok: false, error: 'Invalid desktop app link.' };
    }
    let launched = 0;
    for (const [i, url] of valid.entries()) {
      if (i > 0) sleepSync(450);
      if (openDeepLinkUrl(url)) launched++;
    }
    return launched ? { ok: true, launched } : { ok: false, error: 'Could not open desktop app link.' };
  }
  if (msg?.action === 'launch') {
    const agent = String(msg.agent || '');
    const bin = agents[agent];
    if (!bin) return { ok: false, error: `${agent} was not found on this computer.` };
    const sessions = Array.isArray(msg.sessions) ? msg.sessions : [];
    if (!sessions.length) return { ok: false, error: 'No session prompt received.' };
    if (sessions.length > MAX_SESSIONS) return { ok: false, error: 'Too many sessions.' };
    if (!IS_WIN && agent === 'antigravity' && bin.endsWith('.app')) {
      const cleanFolder = typeof msg.folder === 'string' ? msg.folder.replace(/[\x00-\x1f\x7f]/g, ' ').trim() : '';
      const folderLine = cleanFolder ? `Working folder: ${cleanFolder}\n\n` : '';
      const combined = sessions.map((s) => `${folderLine}${String(s?.prompt || '')}`).join('\n\n---\n\n');
      return openAntigravityDesktop(bin, combined);
    }
    const resolved = resolveWorkingFolder(msg.folder);
    if (!resolved.ok) return { ok: false, error: resolved.error };
    let launched = 0;
    for (const [i, s] of sessions.entries()) {
      if (IS_WIN) {
        const builtWin = buildWindowsPowerShell(agent, bin, resolved.folder, s, i);
        if (openInWindowsPowerShell(builtWin.encoded)) launched++;
        else fs.rmSync(builtWin.dir, { recursive: true, force: true });
        continue;
      }
      const built = buildShellCommand(agent, bin, resolved.folder, s, i);
      if (!built) continue;
      if (openInTerminal(built.cmd)) {
        launched++;
      } else {
        fs.rmSync(built.dir, { recursive: true, force: true });
      }
    }
    if (!launched && !resolved.explicit) {
      fs.rmSync(resolved.folder, { recursive: true, force: true });
    }
    return launched ? { ok: true, launched, binary: bin } : { ok: false, error: 'Could not launch a terminal window.' };
  }
  return { ok: false, error: 'Unknown action.' };
}

function sendReplyAndExit(obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([header, body]), () => process.exit(0));
}

let handled = false;
let input = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  if (handled) return;
  input = Buffer.concat([input, chunk]);
  if (input.length < 4) return;
  const len = input.readUInt32LE(0);
  if (len > 2 * 1024 * 1024) {
    handled = true;
    sendReplyAndExit({ ok: false, error: 'Message too large.' });
    return;
  }
  if (input.length < 4 + len) return;
  handled = true;
  const raw = input.subarray(4, 4 + len).toString('utf8');
  try {
    sendReplyAndExit(handleMessage(JSON.parse(raw)));
  } catch (e) {
    sendReplyAndExit({ ok: false, error: e?.message || 'Invalid JSON.' });
  }
});
