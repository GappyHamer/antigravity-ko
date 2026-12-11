/**
 * src/locale-ko.mjs — Korean & English locale metadata, script validators & dynamic UI patterns
 */

export const KO_LOCALE_SPEC = Object.freeze({
  code: 'ko',
  name: '한국어',
  englishName: 'Korean',
  scriptType: 'non-latin',
  promptFile: 'ko.md',
  contextOverrides: Object.freeze({
    dialogPlan: '구독 플랜',
    globalDefault: '전역 기본값',
    permDefault: '기본 (민감 작업 확인)',
    buttonView: '보기',
    promptType: '입력',
    themeSystem: '시스템 설정 따르기',
    contextFree: '여유 공간',
    aiStudioLeadAdd: ''
  }),
  patterns: Object.freeze({
    pctLeft: '{0}% 남음',
    ago: '{0}{unit} 전',
    lessThanOneMin: '1분 미만',
    resetsIn: '{0} 후 초기화',
    windowLimitResets: '{0}{unit} 한도, {1} 후 초기화',
    namedLimitResets: '{period} 한도, {0} 후 초기화',
    modelNamedLimit: '{0} {period} 한도',
    filesChanged: '파일 {0}개 변경됨',
    toolsCount: '도구 {0}개',
    toolsExcluded: '도구 {0}개 제외됨',
    activeConvs: '진행 중인 대화 {0}개',
    updatesCount: '업데이트 {0}개',
    projectsCount: '프로젝트 {0}개',
    seeAll: '모두 보기 ({0})',
    showMoreSubagents: '서브에이전트 {0}개 더 보기',
    workedUpdates: '{0} 동안 작업 · 업데이트 {1}개',
    workedFor: '{0} 동안 작업',
    thoughtFor: '{0} 동안 생각함',
    runningFor: '{0} 동안 실행 중',
    exitedCode: '종료 코드 {0}',
    yourPlan: '현재 플랜: {0}',
    availableCredits: '사용 가능한 AI 크레딧: {0}',
    startedDuring: '"{0}" 진행 중 시작됨',
    startedFrom: '"{0}"에서 시작됨',
    commentsInFile: '"{1}에 댓글 {0}개"',
    updatedDate: '{mon}월 {day}일 {time} 업데이트',
    updatedTime: '{time} 업데이트',
    tokenCategoryCount: '{0}: {1} 토큰',
    tokenCategories: Object.freeze({
      rules: '규칙',
      skills: '스킬',
      'mcp tools': 'MCP 도구',
      system: '시스템',
      conversation: '대화',
      context: '컨텍스트',
      tools: '도구',
      memory: '메모리',
      files: '파일'
    }),
    showBreakdowns: '세부 내역 {0}개 펼치기',
    hideBreakdowns: '세부 내역 {0}개 접기',
    stepsProgress: '{0}/{1}단계 완료',
    loadOlderShowing: '이전 메시지 불러오기 ({1}개 중 {0}개 표시 중)',
    noMoreOlderShowing: '이전 메시지가 더 이상 없습니다 ({1}개 중 {0}개 표시 중)',
    turnOf: '{0} / {1}턴',
    stillThinkingSec: '계속 생각 중, {0}초 경과',
    runningTask: '실행 중: {0}',
    searchingTask: '검색 중: {0}',
    editingTask: '편집 중: {0}',
    readingTask: '읽는 중: {0}',
    closeTarget: '{0} 닫기',
    sendFeedbackAs: '{0} 계정으로 피드백 보내기',
    selectModelCurrent: '모델 선택, 현재: {0}',
    modelLockedRunning: '모델: {0} (에이전트 실행 중에는 모델을 변경할 수 없습니다)',
    permSelectorCurrent: '에이전트 권한 프리셋 선택기, 현재: {0}',
    permLockedRunning: '에이전트 권한 프리셋: {0} (에이전트 실행 중에는 권한을 변경할 수 없습니다)',
    shortcutFor: '"{action}" 단축키: {keys}',
    addShortcutFor: '"{action}" 단축키 추가',
    removeShortcutFor: '"{action}" 단축키 {keys} 제거',
    usedHourLimitRefresh: '{0}시간 한도 중 일부를 사용했으며, {1} 후 완전히 초기화됩니다',
    usedNamedLimitRefresh: '{period} 한도 중 일부를 사용했으며, {0} 후 완전히 초기화됩니다',
    periods: Object.freeze({ weekly: '주간', daily: '일일', monthly: '월간' }),
    units: Object.freeze({ s: '초', m: '분', h: '시간', d: '일', w: '주', mo: '개월', y: '년' }),
    stepVerbs: Object.freeze({ explored: '탐색', edited: '편집', ran: '실행' }),
    stepNouns: Object.freeze({ file: '개 파일', artifact: '개 아티팩트', command: '개 명령어' }),
    stepJoiner: ', ',
    stepPhrases: Object.freeze({
      explored: '확인함',
      'explored file': '파일 확인함',
      'explored files': '파일 확인함',
      'explored artifact': '아티팩트 확인함',
      'explored artifacts': '아티팩트 확인함',
      'explored file and artifact': '파일 및 아티팩트 확인함',
      'explored files and artifact': '파일 및 아티팩트 확인함',
      'explored file and artifacts': '파일 및 아티팩트 확인함',
      'explored files and artifacts': '파일 및 아티팩트 확인함',
      'ran command': '명령어 실행함',
      'ran commands': '명령어 실행함',
      edited: '편집함',
      'edited file': '파일 편집함',
      'edited files': '파일 편집함',
      'edited artifact': '아티팩트 편집함',
      'edited artifacts': '아티팩트 편집함',
      'edited file and artifact': '파일 및 아티팩트 편집함',
      'edited files and artifact': '파일 및 아티팩트 편집함',
      'edited file and artifacts': '파일 및 아티팩트 편집함',
      'edited files and artifacts': '파일 및 아티팩트 편집함'
    }),
    justNow: '방금',
    greetings: Object.freeze([
      '안녕하세요, {name}님. 오늘 어떤 작업을 해볼까요?',
      '반가워요, {name}님. 오늘 무엇을 만들어 볼까요?',
      '안녕하세요! 오늘 무엇을 만들어 볼까요?',
      '다시 오셨군요. 어디서부터 이어서 할까요?',
      '다시 오셨군요, {name}님. 어디서부터 이어서 할까요?',
      '반갑습니다. 다음 작업은 무엇인가요?',
      '반갑습니다, {name}님. 다음 작업은 무엇인가요?'
    ]),
    installTarget: '{0} 설치',
    detailsFor: '{0} 세부 정보',
    moreActionsFor: '{0} 추가 작업',
    seeMoreIn: '{0} 더 보기',
    pluginsIn: '{0} 플러그인',
    filterSkillsRules: '스킬 및 규칙 필터: {0}',
    fixWithAgent: '에이전트로 수정: {0}',
    plusMore: '+{0}개 더보기',
    xOfYDone: '{0}/{1} 완료',
    waitingOnMember: '@{0} 대기 중',
    workingForMember: '@{0} 지원 중',
    suffixDefault: '{0} (기본값)',
    suffixExperimental: '{0} (실험 기능)',
    moveToGroupNamed: '그룹으로 이동: {0}',
    removeFromRecent: '최근 항목에서 {0} 제거',
    systemDefaultApp: '시스템 기본값 ({0})',
    stepsCount: '{0}단계',
    leavingOnDate: '{mon}월 {day}일에 종료됩니다.',
    sentenceJoiner: '. ',
    stepsShowPlan: '{0}/{1}단계 완료 · 계획 보기',
    fileSizeLimit: '파일이 표시 한도인 {0}MB를 초과하여(현재 {1}MB) 여기에서 열거나 다운로드할 수 없습니다.',
    modelRemovedOnDate: '{model} 모델은 {year}년 {mon}월 {day}일에 Antigravity에서 제거됩니다.',
    selectModelAfterTurn: '모델 선택, 현재: {0} (/btw 및 이번 턴 이후 전송되는 메시지에 적용)',
    turnsSuffix: '{0}, {1}턴',
    threadsOpen: '열린 스레드 {0}개',
    postsCount: '게시물 {0}개',
    overDuration: '{0} 이상',
    pctUsed: '{0}% 사용됨',
    tokensOfTotal: '{0} / {1} 토큰',
    contextWindowPctFull: '컨텍스트 창 {0}% 사용됨',
    pctContextWindowUsed: '컨텍스트 창의 {0}% 사용됨',
    planStepsDone: '계획: {0}/{1}단계 완료',
    toggleTarget: '{0} 전환',
    breadcrumbProject: '프로젝트: {0}',
    breadcrumbConversation: '대화: {0}',
    showMoreCount: '{0}개 더 보기',
    tasksRunning: '작업 {0}개 실행 중',
    subagentsRunning: '서브에이전트 {0}개 실행 중',
    bgTasksRunning: '백그라운드 작업 {0}개 실행 중',
    pinnedConvs: '고정된 대화 {0}개',
    selectSidebarItem: '사이드바 항목 {0} 선택'
  })
});

export const SUPPORTED_LOCALES = Object.freeze({
  ko: KO_LOCALE_SPEC
});

export const LOCALE_MENU_OPTIONS = Object.freeze([
  { code: 'ko', label: '한국어 (Korean)' },
  { code: 'en', label: 'English (원본)' }
]);

export const RE_KOREAN_SCRIPT = /[\uac00-\ud7af\u3131-\u318e]/;

export function normalizeLocaleCode(raw) {
  const input = String(raw || '').trim().toLowerCase().replace('_', '-');
  if (!input) return 'ko';
  if (input === 'en' || input === 'en-us' || input === 'english' || input === 'off') return 'en';
  if (input === 'ko' || input === 'ko-kr' || input === 'kr' || input === 'korean' || input === 'on') return 'ko';
  return 'ko';
}

export function getLocaleSpec(localeCode = 'ko') {
  const code = normalizeLocaleCode(localeCode);
  return {
    ...KO_LOCALE_SPEC,
    code: code === 'en' ? 'ko' : code,
    contextOverrides: { ...KO_LOCALE_SPEC.contextOverrides },
    patterns: { ...KO_LOCALE_SPEC.patterns }
  };
}
