package com.ssafy.rawfishs.infrastructure.storage;

public interface FileStorageClient {
    String upload(String prefix, byte[] file, String originalFileName);

    byte[] download(String filePath);
}
