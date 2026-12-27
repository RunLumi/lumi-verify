// A cue is a question for a reviewer. It never changes a finding or a verdict.
// Use fixed messages, never runner output, test titles, source text or PR prose.
const prompts = {
  REPLAY_EDIT: 'The same test now expects a different value. Confirm the requirement and replay the prior expectation on the new implementation.',
  REPLAY_REMOVAL: 'Check for a move or an intentional retirement. If the old requirement still holds, replay the removed tests on both revisions and keep the new tests.',
  COVERED_SURVIVOR: 'LCOV reports a hit where the mutation report lists a survivor. Confirm both runs used this revision, then try an input that distinguishes the two behaviors.',
  SURVIVOR: 'A reported mutation survived. Check for equivalent behavior before proposing a test with an independently expected result.',
  NO_COVERAGE: 'The mutation report shows no coverage here. Check test selection and instrumentation before adding a test.',
  LCOV_MISS: 'LCOV reports a miss. Check report freshness and exercise the changed branch with a valid input and a failing neighbor.'
};

export function nextCheck(plan, coverage, mutations) {
  const candidate = plan.replayCandidates[0];
  if (candidate) {
    const {path, lines} = candidate;
    const code=candidate.edited?'REPLAY_EDIT':'REPLAY_REMOVAL';
    return {code, path, side:'base', line:lines[0], count:lines.length,
      evidence:'diff', prompt:prompts[code]};
  }
  if (mutations) {
    const files = new Map(coverage?.files.map(file => [file.path, file]));
    let firstSurvivor, uncovered;
    // Imported reports might be unrelated runs. Join only explicit line hits
    // at a changed mutant start, never a basename or a file percentage.
    for (const f of mutations.findings) {
      if (f.status === 'Survived') {
        if (files.get(f.path)?.hit.includes(f.line)) return imported('COVERED_SURVIVOR', f);
        firstSurvivor ??= f;
      }
      if (f.status === 'NoCoverage') uncovered ??= f;
    }
    if (firstSurvivor) return imported('SURVIVOR', firstSurvivor);
    if (uncovered) return imported('NO_COVERAGE', uncovered);
  }
  const f = plan.findings[0];
  if (f) return {code:f.code, path:f.path, side:f.lines[0]?.side ?? null,
    line:f.lines[0]?.line ?? null, evidence:'heuristic', prompt:f.message};
  const miss = coverage?.files.find(file => file.missed.length);
  return miss ? imported('LCOV_MISS', {path:miss.path, line:miss.missed[0]}) : null;
}

function imported(code, {path,line}) {
  return {code, path, side:'head', line, evidence:'untrusted-import', prompt:prompts[code]};
}

// Preserve exact revisions and digests. Omit source-controlled labels, arbitrary
// ref names and overlong filenames from the compact agent response.
export function brief(report) {
  const {schemaVersion,toolVersion,kind,verdict,scope,nextCheck:cue} = report;
  const pr = kind === 'pr-review';
  const input = pr ? report.input : {
    base:report.input.base, head:report.input.head,
    committedSha256:report.committed?.input.sha256 ?? null, workingSha256:report.working.input.sha256
  };
  const summary = pr ? {
    ...report.plan.summary, reviewSignals:report.plan.findings.length,
    replayFiles:report.plan.replayCandidates.length,
    coverageSha256:report.coverage?.input.reportSha256 ?? null,
    mutationSha256:report.mutations?.input.reportSha256 ?? null,
    mutationCounts:report.mutations?.counts ?? null
  } : report.summary;
  const nextCheck = cue && cue.path.length > 240 ? {...cue,path:null,pathOmitted:true} : cue;
  const limitationCount=report.limitations.length+(pr?0:(report.committed?.limitations.length??0)+report.working.limitations.length);
  return {schemaVersion,toolVersion,kind,verdict,scope,input,summary,nextCheck,
    compact:true,limitationCount,
    notice:'One lead at most. Inspect the full report for other signals, omissions and unknowns.'};
}

export function cueText(cue, literal = JSON.stringify) {
  const where = cue.path ? literal(cue.path) : 'path omitted';
  const location = cue.line ? ' ('+cue.side+' line '+cue.line+')' : '';
  const label = cue.code==='REPLAY_EDIT'?'edited expectation':'removed test title';
  const count = cue.count ? ' · '+cue.count+' '+label+(cue.count===1?'':'s') : '';
  return cue.code.toLowerCase().replaceAll('_',' ')+' · '+where+location+count+' — '+cue.prompt;
}
