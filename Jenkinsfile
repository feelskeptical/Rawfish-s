pipeline {
    agent any

    environment {
        DOCKER_IMAGE = "frontend-app"
        DOCKER_TAG = "${BUILD_NUMBER}"
        GITLAB_CREDENTIAL_ID = 'gitlab-credentials'
    }

    stages {
        stage('Checkout') {
            steps {
                git branch: 'FE_dev',
                    credentialsId: "${GITLAB_CREDENTIAL_ID}",
                    url: 'https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git'
            }
        }

        stage('Create Env') {
            steps {
                dir('frontend') {
                    sh '''
                        echo "VITE_API_BASE_URL=https://i14d207.p.ssafy.io/api/v1" > .env
                        echo "VITE_OPENVIDU_SERVER_URL=wss://i14d207.p.ssafy.io/livekit" >> .env
                        echo "VITE_MOCK_MODE=false" >> .env
                        echo "VITE_WS_BASE_URL=wss://i14d207.p.ssafy.io" >> .env
                        # AI 서버는 나중에 설정
                        # echo "VITE_AI_SERVER_URL=wss://[AI_SERVER_URL]/asr" >> .env
                    '''
                }
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build -t ${DOCKER_IMAGE}:${DOCKER_TAG} .
                    docker tag ${DOCKER_IMAGE}:${DOCKER_TAG} ${DOCKER_IMAGE}:latest
                '''
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    # 기존 컨테이너 중지 및 제거
                    docker stop ${DOCKER_IMAGE} || true
                    docker rm ${DOCKER_IMAGE} || true

                    # 새 컨테이너 실행
                    docker run -d \
                        --name ${DOCKER_IMAGE} \
                        --restart=unless-stopped \
                        -p 3000:80 \
                        ${DOCKER_IMAGE}:latest
                '''
            }
        }

        stage('Cleanup') {
            steps {
                sh '''
                    # 오래된 이미지 정리 (최신 2개 버전만 유지)
                    docker images ${DOCKER_IMAGE} --format "{{.Tag}}" | grep -v latest | tail -n +3 | xargs -r -I {} docker rmi ${DOCKER_IMAGE}:{} || true
                '''
            }
        }
    }

    post {
        success {
            echo 'Deployment successful!'
        }
        failure {
            echo 'Deployment failed!'
        }
        always {
            cleanWs()
        }
    }
}
