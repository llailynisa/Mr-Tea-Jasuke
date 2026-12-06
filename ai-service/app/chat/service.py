import time

from app.chat import prompts
from app.chat.schemas import ChatRequest, ChatResponse, ChatSource
from app.guardrails import rules
from app.llm.base import LLMError
from app.intent import classifier
from app.rag import prompting as sop_prompting
from app.rag.retriever_faiss import retrieve

_ENUM = {
    "cek_stok": "CEK_STOK",
    "omzet_penjualan": "OMZET_PENJUALAN",
    "perkiraan_belanja": "PERKIRAAN_BELANJA",
    "sop_panduan": "SOP_PANDUAN",
}


def _generate(providers, system, history, message):
    """Coba provider berurutan; kembalikan (teks, provider yang menjawab)."""
    err = None
    for p in providers:
        try:
            return p.generate(system, history, message), p
        except LLMError as e:
            err = e
    raise err


def jawab(req: ChatRequest, provider) -> ChatResponse:
    t0 = time.perf_counter()
    providers = provider if isinstance(provider, (list, tuple)) else [provider]

    def hasil(answer, intent=None, refused=False, sources=(), llm=None):
        return ChatResponse(
            sessionId=req.sessionId, answer=answer, intent=intent, refused=refused,
            sources=list(sources), provider=llm.name if llm else None,
            model=llm.model if llm else None,
            latencyMs=int((time.perf_counter() - t0) * 1000),
        )

    alasan = rules.pra_cek(req.message)
    if alasan:
        return hasil(prompts.SAPAAN if alasan == "sapaan" else prompts.PENOLAKAN, refused=True)

    pred = classifier.predict(req.message)
    label = pred.label
    if label == "di_luar_konteks" or rules.pasca_cek(label, pred.confidence):
        return hasil(prompts.PENOLAKAN, refused=True)

    intent = _ENUM[label]
    if intent == "SOP_PANDUAN":
        sumber = retrieve(req.message, k=5)
        if not sumber:
            return hasil(prompts.SOP_TIDAK_TAHU, intent)
        history = [t.model_dump() for t in req.history]
        mentah, llm = _generate(providers, sop_prompting.system_prompt(sumber), history, req.message)
        if sop_prompting.tidak_tahu(mentah):
            return hasil(prompts.SOP_TIDAK_TAHU, intent, llm=llm)
        jawaban, dipakai = sop_prompting.rapikan(mentah, sumber)
        sources = [ChatSource(type="SOP_DOCUMENT", title=s.title, section=s.section) for s in dipakai]
        return hasil(jawaban, intent, sources=sources, llm=llm)

    data = prompts.data_untuk(intent, req.context)
    if data is None:
        return hasil(prompts.TIDAK_TERSEDIA[intent], intent)

    history = [t.model_dump() for t in req.history]
    jawaban, llm = _generate(providers, prompts.SYSTEM.format(data=data), history, req.message)
    return hasil(jawaban, intent, sources=[ChatSource(type="DATABASE", title="Data toko")], llm=llm)
