package com.holdyngs.agrootechhss.repo;

import com.holdyngs.agrootechhss.domain.User;
import com.holdyngs.agrootechhss.domain.Enums;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    List<User> findByRole(Enums.Role role);
}
