<script>
  import { onMount, tick } from 'svelte';
  import '../style.css';

  const weekdays = [{ day: 1, name: 'Monday' }, { day: 2, name: 'Tuesday' }, { day: 3, name: 'Wednesday' },
    { day: 4, name: 'Thursday' }, { day: 5, name: 'Friday' }, { day: 6, name: 'Saturday' }, { day: 0, name: 'Sunday' }];
  const desktop = Boolean(window.uniform);
  const mac = navigator.userAgent.includes('Mac');
  let settings = $state({ enabled: true, message: 'Uniform check! Are you wearing a tie?', volume: 80, voice: '', rate: 1, launchAtLogin: false, reminders: [] });
  let voices = $state([]);
  let recommendedVoice = $state('');
  let voiceError = $state('');
  let saved = $state('');
  let ready = $state(!desktop);
  let packaged = $state(false);
  let saving = $state(false);
  let status = $state({ speaking: false, error: '', lastPlayed: null });
  let error = $state('');
  let now = $state(Date.now());
  let list = $state();
  const dirty = $derived(JSON.stringify(settings) !== saved);
  const busy = $derived(!ready || saving || status.speaking);
  const canSave = $derived(desktop && ready && dirty && !saving);
  const config = $derived(saved ? JSON.parse(saved) : null);
  const next = $derived.by(() => {
    if (!config?.enabled) return null;
    const candidates = [];
    for (const reminder of config.reminders.filter((r) => r.enabled)) {
      for (let offset = 0; offset <= 7; offset++) {
        const date = new Date(now);
        date.setDate(date.getDate() + offset);
        const [h, m] = reminder.time.split(':').map(Number);
        date.setHours(h, m, 0, 0);
        if (reminder.days.includes(date.getDay()) && date.getTime() > now) candidates.push(date);
      }
    }
    return candidates.sort((a, b) => a - b)[0] ?? null;
  });
  const nextLabel = $derived(status.speaking ? 'Speaking…' : !config ? '' : !config.enabled ? 'Paused'
    : next ? `Next: ${next.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Nothing scheduled');

  onMount(() => {
    if (!desktop) return;
    window.uniform.get().then((result) => {
      settings = result.settings;
      saved = JSON.stringify(result.settings);
      status = result.status;
      packaged = result.packaged;
      ready = true;
    }).catch((e) => { error = e.message; });
    refreshVoices();
    const unsubscribe = window.uniform.onStatus((value) => { status = value; });
    const timer = setInterval(() => { now = Date.now(); }, 15000);
    return () => { unsubscribe(); clearInterval(timer); };
  });

  async function refreshVoices() {
    voiceError = '';
    try {
      const result = await window.uniform.voices();
      voices = result.voices;
      recommendedVoice = result.voices.find((v) => v.id === result.recommended)?.name ?? '';
    } catch { voiceError = 'Voices did not load.'; }
  }

  async function addReminder() {
    settings.reminders.push({ id: crypto.randomUUID(), time: '09:00', days: [1, 2, 3, 4, 5], enabled: true });
    await tick();
    list.querySelector('.row:last-child input[type=time]')?.focus();
  }

  function toggleDay(reminder, day) {
    reminder.days = reminder.days.includes(day) ? reminder.days.filter((d) => d !== day) : [...reminder.days, day];
  }

  async function save() {
    if (settings.reminders.some((r) => !r.days.length)) { error = 'Choose at least one day for every reminder.'; return; }
    saving = true; error = '';
    try {
      const result = await window.uniform.save($state.snapshot(settings));
      settings = result;
      saved = JSON.stringify(result);
    } catch (e) { error = e.message; }
    finally { saving = false; }
  }

  async function preview() {
    error = '';
    try { await window.uniform.test($state.snapshot(settings)); }
    catch (e) { error = e.message; }
  }

  function onkeydown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (canSave) save(); }
  }
</script>

<svelte:window {onkeydown} />
<svelte:head><title>Uniform Check</title></svelte:head>

<div class="app" class:inset={desktop && mac}>
  <header class="toolbar">
    {#if !desktop || mac}<h1>Uniform Check</h1>{/if}
    <label class="master"><input type="checkbox" class="switch" bind:checked={settings.enabled} disabled={busy} />Reminders</label>
    <span class="spacer"></span>
    <span class="save-state" class:unsaved={dirty && desktop} role="status">{!desktop || !ready ? '' : saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>
    <button class="primary" onclick={save} disabled={!canSave} title={mac ? 'Save (⌘S)' : 'Save (Ctrl+S)'}>Save</button>
  </header>

  <div class="banner" role="alert">{#if error || status.error}<p>{error || status.error}</p>{:else if !desktop}<p class="info">Browser preview. Saving and speech need the desktop app.</p>{/if}</div>

  <main>
    <section class="pane" aria-labelledby="schedule-heading">
      <div class="pane-head"><h2 id="schedule-heading">Schedule</h2><span class="count">{settings.reminders.length}/50</span>
        <button onclick={addReminder} disabled={busy || settings.reminders.length >= 50}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add</button></div>
      <div class="list" bind:this={list}>
        <fieldset disabled={busy}>
          {#each settings.reminders as reminder, i (reminder.id)}
            <div class="row" class:off={!reminder.enabled}>
              <input type="time" required bind:value={reminder.time} aria-label={`Time for reminder ${i + 1}`} />
              <div class="days" role="group" aria-label={`Days for reminder ${i + 1}`}>
                {#each weekdays as { day, name } (day)}<button class="day" class:selected={reminder.days.includes(day)} aria-pressed={reminder.days.includes(day)} aria-label={`${name} for reminder ${i + 1}`} title={name} onclick={() => toggleDay(reminder, day)}>{name.slice(0, 2)}</button>{/each}
              </div>
              <input type="checkbox" class="switch" bind:checked={reminder.enabled} aria-label={`Enable reminder ${i + 1}`} />
              <button class="icon" title="Remove" aria-label={`Remove reminder ${i + 1}`} onclick={() => { settings.reminders = settings.reminders.filter((r) => r.id !== reminder.id); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
              {#if !reminder.days.length}<p class="field-error">Choose at least one day.</p>{/if}
            </div>
          {:else}
            <p class="empty">{ready ? 'No reminders' : error ? '' : 'Loading…'}</p>
          {/each}
        </fieldset>
      </div>
    </section>

    <section class="pane settings" aria-labelledby="announcement-heading">
      <div class="pane-head"><h2 id="announcement-heading">Announcement</h2></div>
      <div class="form">
        <fieldset disabled={busy}>
          <div class="label-row"><label for="message">Message</label><span class="count">{settings.message.length}/300</span></div>
          <textarea id="message" bind:value={settings.message} maxlength="300" rows="3" required></textarea>

          <div class="label-row"><label for="voice">Voice</label>{#if voiceError}<span class="field-error">{voiceError}</span>{/if}</div>
          <div class="voice">
            <select id="voice" bind:value={settings.voice} disabled={!desktop}>
              <option value="">Recommended{recommendedVoice ? ` · ${recommendedVoice}` : ''}</option>
              {#if settings.voice && !voices.some((v) => v.id === settings.voice)}<option value={settings.voice}>Unavailable voice</option>{/if}
              {#each voices as voice (voice.id)}<option value={voice.id}>{voice.name} · {voice.language}{voice.quality === 3 ? ' · Premium' : voice.quality === 2 ? ' · Enhanced' : ''}</option>{/each}
            </select>
            <button class="icon" title="Reload voices" aria-label="Reload voices" onclick={refreshVoices} disabled={!desktop}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/></svg></button>
          </div>

          <div class="label-row"><label for="rate">Speed</label><output for="rate">{settings.rate.toFixed(2)}×</output></div>
          <input id="rate" type="range" min="0.7" max="1.3" step="0.05" bind:value={settings.rate} />

          <div class="label-row"><label for="volume">Volume</label><output for="volume">{settings.volume}%</output></div>
          <input id="volume" type="range" min="1" max="100" step="1" bind:value={settings.volume} />
        </fieldset>

        <!-- outside the fieldset so Stop stays clickable while speaking -->
        {#if status.speaking}<button class="wide" onclick={() => window.uniform.stop()}>Stop</button>
        {:else}<button class="wide" onclick={preview} disabled={!desktop || !ready || saving || !settings.message.trim()}>Preview</button>{/if}
        <p class="hint">Preview sets the system volume, then restores it.</p>

        <label class="check"><input type="checkbox" bind:checked={settings.launchAtLogin} disabled={!packaged || busy} />Start at login{#if desktop && ready && !packaged}<span class="hint">(installed app only)</span>{/if}</label>
      </div>
    </section>
  </main>

  <footer><span class="dot" class:idle={!next || status.speaking}></span><span role="status">{nextLabel}</span><span class="spacer"></span><span>Close keeps it running in the {mac ? 'menu bar' : 'system tray'}. Skipped while asleep.</span></footer>
</div>
