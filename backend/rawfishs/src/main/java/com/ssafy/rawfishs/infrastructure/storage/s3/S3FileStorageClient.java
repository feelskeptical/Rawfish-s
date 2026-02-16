package com.ssafy.rawfishs.infrastructure.storage.s3;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;


@Slf4j
@Component
public class S3FileStorageClient implements FileStorageClient {
    private final S3Client s3Client;
    private final String bucketName;

    public S3FileStorageClient(
            S3Client s3Client,
            @Value("${cloud.aws.s3.bucket}") String bucketName
    ) {
        this.s3Client = s3Client;
        this.bucketName = bucketName;
    }

    @Override
    public String upload(String prefix, byte[] file, String originalFileName) {
        try {
            String fileName = System.currentTimeMillis() + "_" + originalFileName;
            String filePath = prefix + "/" + fileName;

            s3Client.putObject(request -> request.bucket(bucketName).key(filePath),
                    RequestBody.fromBytes(file));

            return filePath;
        } catch (Exception e) {
            log.error("[error] 파일을 S3에 업로드 할 수 없습니다.", e);
            throw new BusinessException(ErrorType.FILE_UPLOAD_FAILED);
        }
    }

    @Override
    public byte[] download(String key) {
        try {
            return s3Client.getObjectAsBytes(request ->
                    request.bucket(bucketName).key(key)
            ).asByteArray();
        } catch (Exception e) {
            log.error("[error] 파일을 S3에서 다운로드 할 수 없습니다.", e);
            throw new BusinessException(ErrorType.FILE_DOWNLOAD_FAILED);
        }
    }
}
