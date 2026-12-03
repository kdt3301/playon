// SQL·응답 변환 공통 도우미 (여러 라우터가 같은 규칙을 쓰도록 한곳에 둠)

// DB 날짜 → ISO 문자열 (없으면 null)
export const toIso = value => (value instanceof Date ? value.toISOString() : value ?? null);

// LIKE 검색어: 와일드카드(% _)와 역슬래시를 글자 그대로 찾도록 이스케이프한 뒤 앞뒤 %
export const likeTerm = term => `%${term.replace(/[\\%_]/g, char => `\\${char}`)}%`;
