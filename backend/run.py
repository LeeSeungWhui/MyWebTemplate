"""
파일명: backend/run.py
작성자: LSH
갱신일: 2026-02-24
설명: 로컬 실행 엔트리. config.ini를 읽어 uvicorn 기동
"""

import uvicorn

from lib.Config import getConfig


def loadConfig():
    """
    설명: 실행 시점 설정(config.ini) 로딩
    반환값: ConfigParser 인스턴스를 반환하며, 이후 uvicorn 포트/옵션 계산에 사용
    갱신일: 2026-02-24
    """
    return getConfig()


if __name__ == "__main__":
    config = loadConfig()
    serverConfig = config["SERVER"]

    uvicorn.run(
        "server:app",
        host="127.0.0.1",
        port=serverConfig.getint("port", 4001),
        proxy_headers=False,
        access_log=False,
        reload=True,
    )
