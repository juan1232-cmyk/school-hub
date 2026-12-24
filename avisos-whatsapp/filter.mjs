// Decides which class-group messages matter. Pure: no network, no disk, no AI.

/** Lowercase, no accents (ñ becomes n), single spaces. */
export function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

const EXAM = /\b(examen(es)?|parcial(es)?|recu|recus|recuperacion(es)?|controles|quiz|examencito)\b|\b(el|un|hay|del|tenemos) (control|test|oral)\b(?! de asistencia)/
const HOMEWORK = /\b(deberes|tareas?|ejercicios?|entregas?|entregar|entregad|entregarlo|trabajos?|redaccion|comentario de texto|lamina|resumen|cuestionario|aula virtual|exposicion|presentacion)\b/
const MATERIAL = /\b(traer|traed|llevar|llevad|traigais|lleveis)\b/
const MATERIAL_THING = /\b(libro|cuaderno|calculadora|compas|regla|bata|chandal|autorizacion|dinero|ordenador|portatil|material|folios|flauta|dni)\b/

/** Things that change the day on their own, even with no date in the message. */
const CHANGE = [
  /\bno (hay|tenemos|habra) (clase|insti|cole|examen|control|primera|segunda|tercera|cuarta|quinta|sexta|ultima)\b/,
  /\bno (viene|vendra|ha venido|esta) (el|la) (de|profe|profesora?|tutora?)\b/,
  /\b(el|la) (profe|profesora?|tutora?|de [a-z]+) (no (viene|vendra|ha venido)|ha faltado|falta)\b/,
  /\b(cambio|cambian|cambiado|cambia) (de |el |la )?(aula|clase|hora|horario|fecha|sitio|dia)\b/,
  /\b(entramos|salimos|entrais|salis) (a |antes|mas (tarde|pronto)|una hora)/,
  /\b(excursion|huelga|autorizacion|evaluacion final|salida de clase)\b/,
]
/** Something moved or was called off; only counts next to an exam or homework. */
const MOVED = /\b(aplaza\w*|atrasa\w*|retrasa\w*|adelanta\w*|cancela\w*|pospone\w*|pospuest\w*|cambia\w*|mueve\w*|movid[oa]|anula\w*)\b/

const DATE = new RegExp(
  [
    "\\b(hoy|manana|pasado manana|esta tarde|esta semana|la semana que viene|la proxima semana|el finde)\\b",
    "\\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\\b",
    "\\b([1-9]|[12]\\d|3[01]) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\\b",
    "\\b([1-9]|[12]\\d|3[01])[/-](1[0-2]|0?[1-9])\\b",
    "\\b(el|para el|dia) (dia )?([1-9]|[12]\\d|3[01])\\b(?! (ejercicio|tema|euros))",
  ].join("|"),
)
const DETAIL = /\b(pag|pags|pagina|paginas|tema|temas|ej|ejs|unidad|entra|entran|entraba)\b\.? ?\d*|\b\d+ ?(,|y|al|-) ?\d+\b/

const SUBJECTS = {
  Matemáticas: /\b(mates?|matematicas)\b/,
  Lengua: /\b(lengua|literatura|lite)\b/,
  Inglés: /\b(ingles|english)\b/,
  Historia: /\b(historia|histo)\b/,
  Geografía: /\b(geografia|geo)\b/,
  "Física y Química": /\b(fisica|quimica|fyq|fisi|quimi)\b/,
  Biología: /\b(biologia|bio)\b/,
  Francés: /\b(frances)\b/,
  Filosofía: /\b(filosofia|filo)\b/,
  Economía: /\b(economia|eco)\b/,
  Tecnología: /\b(tecnologia|tecno|informatica|tic)\b/,
  "Educación Física": /\b(educacion fisica|ef|gimnasia)\b/,
  Dibujo: /\b(dibujo|plastica)\b/,
  Música: /\b(musica)\b/,
  Religión: /\b(religion|reli)\b/,
  Latín: /\b(latin)\b/,
}

/** Jokes and complaints that use school words without telling you anything. */
const JOKE = /\b(jaj\w*|jej\w*|jsjs\w*|xd+|lol)\b|😂|🤣|💀/

const QUESTION = /\?|^(alguien|sabeis|cuando|que (hay|entra|habia)|me (pasais|dice)|quien)\b/

export function findSubject(text) {
  const t = normalize(text)
  // "educacion fisica" must not count as "fisica".
  if (SUBJECTS["Educación Física"].test(t)) return "Educación Física"
  for (const [name, re] of Object.entries(SUBJECTS)) if (re.test(t)) return name
  return null
}

function topicOf(t) {
  if (EXAM.test(t)) return "examen"
  if (HOMEWORK.test(t)) return "deberes"
  if (MATERIAL.test(t) && MATERIAL_THING.test(t)) return "material"
  return null
}

const TITLES = { examen: "Examen", deberes: "Deberes", material: "Hay que llevar", cambio: "Cambio" }

function alert(kind, subject, text, question) {
  return { kind, title: subject ? `${TITLES[kind]}: ${subject}` : TITLES[kind], subject, text, question: question ?? null }
}

/**
 * Judges one message on its own.
 * Returns { alert } when it matters, { question } when it only asks about
 * something that matters, or {} for noise.
 */
export function classify(text) {
  const t = normalize(text)
  if (t.length < 4) return {}
  const topic = topicOf(t)
  const subject = findSubject(text)
  const hasDate = DATE.test(t)

  // A question carries no news by itself: its answer does.
  if (QUESTION.test(t)) {
    const asksSchool = topic || CHANGE.some((re) => re.test(t))
    return asksSchool ? { question: { kind: topic ?? "cambio", subject, text } } : {}
  }

  if (topic && MOVED.test(t)) return { alert: alert("cambio", subject, text) }
  if (CHANGE.some((re) => re.test(t)) && !JOKE.test(t)) return { alert: alert("cambio", subject, text) }

  if (topic === "material") return hasDate || subject ? { alert: alert(topic, subject, text) } : {}
  if (topic) {
    const facts = [hasDate, Boolean(subject), DETAIL.test(t)].filter(Boolean).length
    // A joke needs more hard facts than a plain message to get through.
    return facts >= (JOKE.test(t) ? 2 : 1) ? { alert: alert(topic, subject, text) } : {}
  }
  return {}
}

const ANSWER_WINDOW_MS = 15 * 60 * 1000
const REPEAT_WINDOW_MS = 12 * 60 * 60 * 1000

/** Remembers recent questions and alerts, so answers get context and repeats stay quiet. */
export function createScanner() {
  let questions = []
  let sent = []

  return {
    /** @param {{ id: string, text: string, at: number, quotedId?: string }} message */
    scan({ id, text, at, quotedId }) {
      questions = questions.filter((q) => at - q.at < ANSWER_WINDOW_MS || q.id === quotedId)
      sent = sent.filter((s) => at - s.at < REPEAT_WINDOW_MS)

      const result = classify(text)
      if (result.question) {
        questions.push({ ...result.question, id, at })
        return null
      }

      let found = result.alert ?? null
      if (!found) {
        // "el jueves" means nothing alone, but it answers "¿cuándo es el examen?".
        const t = normalize(text)
        const question = quotedId ? questions.find((q) => q.id === quotedId) : questions.at(-1)
        const looksLikeAnswer = (DATE.test(t) || DETAIL.test(t)) && t.length <= 160 && !JOKE.test(t)
        if (question && looksLikeAnswer) {
          found = alert(question.kind, question.subject ?? findSubject(text), text, question.text)
        }
      }
      if (!found) return null

      const when = normalize(text).match(DATE)?.[0] ?? ""
      const key = when || found.subject ? `${found.kind}|${found.subject ?? ""}|${when}` : `${found.kind}|${normalize(text)}`
      if (sent.some((s) => s.key === key)) return null
      sent.push({ key, at })
      return found
    },
  }
}
