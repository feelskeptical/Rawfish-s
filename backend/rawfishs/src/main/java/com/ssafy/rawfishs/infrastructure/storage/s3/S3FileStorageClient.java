package com.ssafy.rawfishs.infrastructure.storage.s3;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Objects;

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
            log.error("Failed to upload file to S3.", e);
            throw new BusinessException(ErrorType.FILE_UPLOAD_FAILED);
        }
    }

    @Override
    public byte[] download(String filePath) {
        if (filePath == null || filePath.isBlank()) {
            throw new BusinessException(ErrorType.FILE_DOWNLOAD_FAILED);
        }

        String key = normalizeKey(filePath);
        String keyWithLeadingSlash = key.startsWith("/") ? key : "/" + key;
        log.info("S3 download request. bucket={}, filePath={}, key={}, keyWithLeadingSlash={}",
                bucketName, filePath, key, keyWithLeadingSlash);

        try {
            return s3Client.getObjectAsBytes(request -> request.bucket(bucketName).key(key))
                    .asByteArray();
        } catch (NoSuchKeyException e) {
            try {
                return s3Client.getObjectAsBytes(request -> request.bucket(bucketName).key(keyWithLeadingSlash))
                        .asByteArray();
            } catch (Exception ex) {
                log.error("Failed to download file from S3.", ex);
                throw new BusinessException(ErrorType.FILE_DOWNLOAD_FAILED);
            }
        } catch (Exception e) {
            log.error("Failed to download file from S3.", e);
            throw new BusinessException(ErrorType.FILE_DOWNLOAD_FAILED);
        }
    }

    private String normalizeKey(String filePath) {
        String key = filePath;
        if (filePath.startsWith("s3://")) {
            key = filePath.substring("s3://".length());
            int slash = key.indexOf('/');
            if (slash >= 0) {
                key = key.substring(slash + 1);
            }
            return stripLeadingSlash(key);
        }
        if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
            try {
                URI uri = new URI(filePath);
                key = uri.getPath();
                String bucketPrefix = "/" + bucketName + "/";
                if (key.startsWith(bucketPrefix)) {
                    key = key.substring(bucketPrefix.length());
                }
            } catch (URISyntaxException e) {
                key = filePath;
            }
        }
        return stripLeadingSlash(key);
    }

    private String stripLeadingSlash(String key) {
        if (key == null) {
            return "";
        }
        if (key.startsWith("/")) {
            return key.substring(1);
        }
        return key;
    }
}
