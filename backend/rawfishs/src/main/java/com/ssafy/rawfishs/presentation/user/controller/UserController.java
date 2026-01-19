package com.ssafy.rawfishs.presentation.user.controller;

import com.ssafy.rawfishs.application.user.service.UserService;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.user.api.UserApi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController implements UserApi {
    private final UserService userService;

    @GetMapping("/check-duplicate")
    public ResponseEntity<?> checkDuplicateUsername(@RequestParam(required = true) String username) {
        return ResponseEntity.ok(SuccessResponse.from(userService.checkDuplicateUsername(username)));
    }
}
