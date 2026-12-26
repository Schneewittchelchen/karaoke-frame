"""Laedt die Modelle fuer Transkription, Wortzeiten und die schnelle Trennung (Teil von npm run setup)."""
from demucs.pretrained import get_model
from torchaudio.pipelines import MMS_FA, WAV2VEC2_ASR_LARGE_LV60K_960H

import listen

get_model("htdemucs")
MMS_FA.get_model(with_star=False)
WAV2VEC2_ASR_LARGE_LV60K_960H.get_model()
listen.download()
