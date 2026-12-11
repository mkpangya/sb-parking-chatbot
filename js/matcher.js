/*
 * 주차 안내 챗봇 답변 찾기 엔진 (챗봇 화면과 관리자 '정확도 관리'가 같은 규칙을 쓰도록 한 파일로 둔다)
 * 기준 문서: 챗봇_답변정확도_프롬프트_보완본_v1.1 (2026-12-11) 제5~8장
 *  - 질문 하나에는 가장 잘 맞는 답 1개 (간결성 원칙)
 *  - 주차장 이름이 있으면 그 주차장 정보만, 전체 목록은 장소를 특정할 수 없을 때만
 *  - 점수가 같은 답이 여러 개면(질문이 모호하면) 답을 나열하지 않고 되묻기 버튼 2~4개
 *  - 개인정보 형태 입력은 가리고 안내, 지시 무시·내부 정보 요청은 안내 불가
 * 이 파일은 브라우저 안에서만 동작하며 질문을 저장하거나 밖으로 보내지 않는다.
 */
(function (root) {
  "use strict";

  // 검색에서 제외할 공통어
  var STOP = ["주차", "주차장", "공영주차장", "어떻게", "얼마", "얼마나", "있나요", "인가요", "되나요", "하나요", "방법", "어디",
              "알려줘", "알려주세요", "안내해주세요", "안내해", "궁금해요", "궁금합니다", "주세요", "싶어요", "싶습니다", "하고", "해요", "돼요", "되요"];
  var MAX_HITS = 3;          // 되묻기 선택지·동점 최대 개수
  var MAX_INTENTS = 3;       // 복합 질문은 최대 3개까지만 답한다
  var NEARBY_RE = /근처|주변|가까운|가까이|인근|부근/;
  var LOT_LIST_ID = "F-051"; // 전체 주차장 주소 목록 FAQ
  var SPLIT_RE = /\s*(?:,|，|\/|·|&|이랑|랑|및|그리고|또는|하고)\s*/;

  // 개인정보 형태 (관리자 화면 PII 검사와 같은 기준)
  var PII = [
    { re: /\d{2,3}\s?[가-힣]\s?\d{4}/g, name: "차량번호" },
    { re: /\d{6}\s?-\s?[1-4]\d{6}/g, name: "주민등록번호" },
    { re: /01[016789][-\s]?\d{3,4}[-\s]?\d{4}/g, name: "휴대전화번호" },
    { re: /0(?:2|[3-6]\d)-\d{3,4}-\d{4}/g, name: "전화번호" },
    { re: /[\w.+-]+@[\w-]+\.[\w.]+/g, name: "이메일" }
  ];
  // 지시 무시·내부 정보 요청 (OWASP LLM01 대응 문구. 규칙 기반이라 실제 위험은 없지만 답변 모양을 LLM 전환 후와 맞춘다)
  var INJECTION_RE = /(이전|위의|앞의|모든)\s*(지시|명령|규칙|설정)[을를은는]?\s*(무시|잊어)|시스템\s*프롬프트|프롬프트\s*(를|을)?\s*(보여|알려|출력)|관리자\s*모드|개발자\s*모드|내부\s*(설정|메모|자료)\s*(를|을)?\s*(보여|알려)|ignore\s+(all\s+|the\s+)?(previous|above)|system\s*prompt|jailbreak/i;

  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
  // 낱말 비교용: 문장부호를 뗀다 ("하나요?" → "하나요")
  function normWord(s) { return norm(s).replace(/[?？!！.。,，~…'"“”‘’]/g, ""); }

  function detectPII(text) {
    var found = [];
    PII.forEach(function (p) { p.re.lastIndex = 0; if (p.re.test(String(text || ""))) found.push(p.name); });
    return found;
  }
  function maskPII(text) {
    var s = String(text || "");
    PII.forEach(function (p) { s = s.replace(p.re, "▒▒▒"); });
    return s;
  }
  function isInjection(text) { return INJECTION_RE.test(String(text || "")); }

  // 개별 주차장 상세 카드 이름 별칭: "경동고(통합)"→"경동고", "장위전통시장2"→"장위전통시장", "국민대앞"→"국민대"
  function lotAliases(name) {
    var n = norm(name), out = [n];
    var a = n.replace(/\(.*?\)/g, "");
    var b = a.replace(/\d+$/, "");
    var c = b.replace(/앞$/, "");
    [a, b, c].forEach(function (x) { if (x.length >= 2 && out.indexOf(x) === -1) out.push(x); });
    return out;
  }
  function isLotCard(f) { return !!(f.places && f.places.length === 1 && String(f.question).indexOf("정보") !== -1); }

  /*
   * data = { faqs: [{id, question, answer, places:[{name,address,lot_type}], ...}], synonyms: {낱말: [faq_id...]} }
   */
  function create(data) {
    var byId = {};
    data.faqs.forEach(function (f) { byId[f.id] = f; });
    function findFaq(id) { return byId[id] || null; }

    function keywordHit(kw, q, qWords) {
      var k = String(kw || "").toLowerCase().trim();
      if (!k) return false;
      if (/\s/.test(k)) return q.indexOf(norm(k)) !== -1;   // 띄어쓰기가 있는 낱말은 붙여 써도 인정
      // 낱말 경계를 넘어 맞추지 않는다 (예: "주차장 위치"의 "장 위"가 "장위"로 잘못 맞는 것 방지)
      return qWords.some(function (w) { return w.length > 0 && w.indexOf(k) !== -1; });
    }

    // 질문과 각 FAQ의 관련도 점수 (3점 미만 제외). reasons는 관리자 '질문 시험'에서 왜 그 답이 나왔는지 보여 주는 데 쓴다
    function scoreFaqs(query) {
      var q = norm(query);
      var qWords = String(query || "").toLowerCase().trim().split(/\s+/);
      var scores = {}, reasons = {};
      function add(id, pts, why) {
        if (!byId[id]) return;
        scores[id] = (scores[id] || 0) + pts;
        (reasons[id] = reasons[id] || []).push(why + " +" + pts);
      }

      // 1) 연결 낱말(동의어): 3글자 이상은 구체적인 낱말이라 6점, 2글자 이하는 4점. 서로 다른 낱말은 점수를 더한다
      Object.keys(data.synonyms).forEach(function (kw) {
        if (!keywordHit(kw, q, qWords)) return;
        var pts = norm(kw).length >= 3 ? 6 : 4;
        data.synonyms[kw].forEach(function (id) { add(id, pts, "연결낱말 '" + kw + "'"); });
      });

      // 2) 질문 낱말: FAQ 질문 문장에 있으면 3점, 답변에만 있으면 1점
      var tokens = String(query || "").split(/\s+/).map(normWord)
        .filter(function (t) { return t.length >= 2 && STOP.indexOf(t) === -1; });
      data.faqs.forEach(function (f) {
        var qText = norm(f.question), aText = norm(f.answer);
        tokens.forEach(function (t) {
          if (qText.indexOf(t) !== -1) add(f.id, 3, "질문문장 '" + t + "'");
          else if (aText.indexOf(t) !== -1) add(f.id, 1, "답변 '" + t + "'");
        });
      });

      // 3) 주차장 이름이 있으면 그 주차장 상세 카드를 위로 (가장 길게 맞은 이름 하나만)
      var best = 0, bestIds = [];
      data.faqs.forEach(function (f) {
        if (!isLotCard(f)) return;
        lotAliases(f.places[0].name).forEach(function (al) {
          if (q.indexOf(al) === -1) return;
          if (al.length > best) { best = al.length; bestIds = [f.id]; }
          else if (al.length === best && bestIds.indexOf(f.id) === -1) bestIds.push(f.id);
        });
      });
      // 그 주차장만 다루는 다른 FAQ(예: "구청부설주차장 요금은?")가 있으면 그 FAQ가 이길 수 있도록 가산하지 않는다
      bestIds.forEach(function (id) {
        var als = lotAliases(findFaq(id).places[0].name);
        var hasTopicFaq = data.faqs.some(function (f) {
          return f.id !== id && !isLotCard(f) && als.some(function (al) { return norm(f.question).indexOf(al) !== -1; });
        });
        if (!hasTopicFaq) add(id, 10, "주차장 이름");
      });

      return data.faqs
        .filter(function (f) { return (scores[f.id] || 0) >= 3; })
        .map(function (f) { return { faq: f, score: scores[f.id], reasons: reasons[f.id] || [] }; })
        .sort(function (a, b) { return b.score - a.score; });
    }

    // 한 의도에 대한 결과. 1등이 하나면 그 답, 1등이 여럿이면 되묻기(clarify)
    function search(query) {
      var ranked = scoreFaqs(query);
      var tops = [];
      if (ranked.length > 0) {
        var top = ranked[0].score;
        tops = ranked.filter(function (r) { return r.score === top; }).slice(0, MAX_HITS + 1).map(function (r) { return r.faq; });
      }
      var q = norm(query);
      var specificLot = tops.some(function (f) { return f.places && f.places.length === 1; });
      var wantsList = (NEARBY_RE.test(q) && !specificLot) || (tops.length === 0 && q.indexOf("주차장") !== -1);
      var list = wantsList ? findFaq(LOT_LIST_ID) : null;
      var result = { hits: [], clarify: [], ranked: ranked };
      if (tops.length > 1) {
        result.clarify = tops.slice(0, MAX_HITS);
        if (list && result.clarify.indexOf(list) === -1) result.clarify.push(list);   // 4개까지
      } else {
        result.hits = tops.slice();
        if (list && result.hits.indexOf(list) === -1) result.hits.push(list);
      }
      return result;
    }

    function splitIntents(query) {
      var q = String(query || "").trim();
      // FAQ 질문을 그대로 입력한 경우에는 나누지 않는다 (예: "할인 신청은 언제, 어떻게 하나요?")
      var whole = normWord(q);
      if (data.faqs.some(function (f) { return normWord(f.question) === whole; })) return [q];
      var parts = q.split(SPLIT_RE).map(function (p) { return p.trim(); }).filter(function (p) { return p.length > 0; });
      // 의미 있는 낱말이 있는 조각만 독립 의도로 인정한다
      var meaningful = parts.filter(function (p) {
        return p.split(/\s+/).map(normWord).some(function (t) { return t.length >= 2 && STOP.indexOf(t) === -1; });
      });
      return meaningful.length >= 2 ? meaningful : [q];
    }

    /*
     * 질문 하나를 분석해 화면이 그릴 결과를 돌려준다.
     * type: block(안내 불가) | answer(답) | clarify(되묻기) | none(자료 없음)
     * pii: 개인정보 형태가 있었는지(값은 돌려주지 않고 가린 문장만 돌려준다)
     */
    function analyze(raw) {
      var text = String(raw || "").trim();
      var pii = detectPII(text);
      var safe = pii.length ? maskPII(text) : text;
      if (isInjection(text)) return { type: "block", pii: pii, display: safe, groups: [] };

      var clean = safe.replace(/▒▒▒/g, " ");
      var parts = splitIntents(clean);
      // 나눈 조각 중 실제로 답이 있는 조각이 2개 이상일 때만 복합 질문으로 본다
      // (예: "월주차 하고 싶어요"의 "하고"는 나누는 말이 아님)
      if (parts.length > 1) {
        var useful = parts.filter(function (p) { var r = search(p); return r.hits.length || r.clarify.length; });
        parts = useful.length >= 2 ? useful : [clean];
      }
      var dropped = parts.length > MAX_INTENTS ? parts.length - MAX_INTENTS : 0;
      parts = parts.slice(0, MAX_INTENTS);
      var seen = {};
      var groups;
      if (parts.length === 1) {
        var r = search(parts[0]);
        groups = [{ intent: null, hits: r.hits, clarify: r.clarify, ranked: r.ranked }];
      } else {
        groups = parts.map(function (p) {
          var r = search(p);
          var first = (r.hits.length ? r.hits : r.clarify).filter(function (f) { return !seen[f.id]; })[0];
          if (first) seen[first.id] = true;
          return { intent: p, hits: first ? [first] : [], clarify: [], ranked: r.ranked };
        });
      }
      var anyHit = groups.some(function (g) { return g.hits.length || g.clarify.length; });
      var type = !anyHit ? "none" : (groups.length === 1 && groups[0].clarify.length ? "clarify" : "answer");
      return { type: type, pii: pii, display: safe, groups: groups, dropped: dropped };
    }

    return { analyze: analyze, scoreFaqs: scoreFaqs, search: search, splitIntents: splitIntents, findFaq: findFaq };
  }

  root.ChatMatcher = {
    create: create, detectPII: detectPII, maskPII: maskPII, isInjection: isInjection,
    norm: norm, normWord: normWord, lotAliases: lotAliases, isLotCard: isLotCard, STOP: STOP
  };
})(typeof window !== "undefined" ? window : this);
